// pc-web/js/service.js
// 「服务」一级模块：业务处理（服务管理）、服务内容（产品管理 & 产品设计器）、运营服务（圈子运营）
(function (root) {
  function countProductStats(p) {
    const stages = Array.isArray(p && p.stages) ? p.stages : [];
    const nodeCount = stages.reduce((sum, st) => sum + (Array.isArray(st.nodes) ? st.nodes.length : 0), 0);
    return { stageCount: stages.length, nodeCount };
  }

  function isProjectCompleted(p) {
    return (p.serviceStatus || (Number(p.currentStep) === 5 || p.status === '已交付结案' ? 'completed' : 'active')) === 'completed';
  }

  function replaceProductInState(state, prod) {
    const list = state.studioData.products || [];
    const idx = list.findIndex(x => x.id === prod.id);
    if (idx !== -1) list[idx] = prod;
    else list.unshift(prod);
    state.studioData.products = list;
  }

  function replaceCircleInState(state, cir) {
    const list = state.studioData.circles || [];
    const idx = list.findIndex(x => x.id === cir.id);
    if (idx !== -1) list[idx] = cir;
    else list.unshift(cir);
    state.studioData.circles = list;
  }

  function replaceOrderInState(state, order) {
    const list = state.studioData.orders || [];
    const idx = list.findIndex(x => x.id === order.id);
    if (idx !== -1) list[idx] = order;
    else list.unshift(order);
    state.studioData.orders = list;
  }

  function replaceLibraryDocInState(state, doc) {
    const list = state.studioData.libraryDocs || [];
    const idx = list.findIndex(x => x.id === doc.id);
    if (idx !== -1) list[idx] = doc;
    else list.unshift(doc);
    state.studioData.libraryDocs = list;
  }

  function formatFileSize(bytes) {
    const b = Number(bytes) || 0;
    if (b <= 0) return '-';
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function fileExtBadge(fileName) {
    const s = String(fileName || '').toLowerCase();
    const m = s.match(/\.([a-z0-9]+)(?:\?|#|$)/);
    const ext = m ? m[1] : '';
    if (ext === 'pdf') return 'PDF';
    if (ext === 'doc' || ext === 'docx') return 'WORD';
    if (ext === 'ppt' || ext === 'pptx') return 'PPT';
    if (ext === 'xls' || ext === 'xlsx') return 'EXCEL';
    if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'IMG';
    if (['mp4', 'mov', 'm4v', 'webm'].includes(ext)) return 'VIDEO';
    if (['mp3', 'm4a', 'wav', 'aac'].includes(ext)) return 'AUDIO';
    return ext ? ext.toUpperCase() : 'FILE';
  }

  function validateUploadFileClient(f) {
    if (!f) return { ok: false, msg: '请选择文件' };
    const isMedia = /\.(mp4|mov|m4v|webm|mp3|m4a|wav|aac)(\?|#|$)/i.test(String(f.name || ''));
    const maxBytes = isMedia ? 200 * 1024 * 1024 : 50 * 1024 * 1024;
    if (f.size > maxBytes) {
      return { ok: false, msg: isMedia ? '音视频单文件不能超过 200MB' : '文档与图片单文件不能超过 50MB', isMedia };
    }
    return { ok: true, isMedia, maxBytes };
  }

  async function openPcAttachmentFile(att, ctx) {
    const { API, showToast } = ctx;
    if (att && att.fileId && att.fileId.startsWith('cloud://') && typeof API.getFileTempUrl === 'function') {
      try {
        const res = await API.getFileTempUrl(att.fileId);
        if (res && res.ok && res.url) {
          window.open(res.url, '_blank');
          return;
        }
      } catch (e) {}
    }
    if (att && att.fileUrl) {
      window.open(att.fileUrl, '_blank');
      return;
    }
    showToast('当前为本地演示附件，切回云开发模式上传真实文件后即可在线打开');
  }

  function removeOrderFromState(state, orderId) {
    state.studioData.orders = (state.studioData.orders || []).filter(x => x.id !== orderId);
  }

  // ==================== 1. 业务处理：服务管理 ====================
  function renderServiceManagement(container, ctx) {
    const { state, API, WF, escapeHtml, showToast } = ctx;
    const projects = state.studioData.projects || [];
    const products = state.studioData.products || [];
    const totalSopNodes = WF.getAllCockpitTasks().length;

    const prodFilter = state.svcMgmtProductFilter || '';
    const productFiltered = projects.filter(p => !prodFilter || p.productId === prodFilter || p.productName === prodFilter || p.type === prodFilter);
    const activeCount = productFiltered.filter(p => !isProjectCompleted(p)).length;
    const completedCount = productFiltered.filter(p => isProjectCompleted(p)).length;

    const owners = Array.from(new Set(projects.map(p => p.ownerName || String(p.consultant || '').split('·')[0].trim()).filter(Boolean)));
    const kw = (state.svcMgmtSearch || '').trim().toLowerCase();

    const filtered = productFiltered.filter(p => {
      const done = isProjectCompleted(p);
      if (state.svcMgmtTab === 'active' && done) return false;
      if (state.svcMgmtTab === 'completed' && !done) return false;
      if (state.svcMgmtOwner) {
        const owner = p.ownerName || String(p.consultant || '').split('·')[0].trim();
        if (owner !== state.svcMgmtOwner) return false;
      }
      if (state.svcMgmtStar && Number(p.starLevel || 5) !== Number(state.svcMgmtStar)) return false;
      if (Number(state.svcMgmtStep) > 0 && Number(p.currentStep) !== Number(state.svcMgmtStep)) return false;
      if (kw && !`${p.name} ${p.phone} ${p.industry} ${p.productName || p.type || ''}`.toLowerCase().includes(kw)) return false;
      return true;
    });

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:13px;font-weight:700;color:#2e2722;">服务产品：</span>
              <select id="smProductSel" class="form-control" style="width:auto;min-width:180px;padding:7px 10px;">
                <option value="">全部产品 (${projects.length})</option>
                ${products.map(pr => `<option value="${escapeHtml(pr.id)}" ${prodFilter === pr.id ? 'selected' : ''}>${escapeHtml(pr.name)}</option>`).join('')}
              </select>
            </div>
            <div style="font-size:13px;color:#7a6f64;background:#faf7f1;padding:6px 12px;border-radius:8px;border:1px solid #e7dfd2;">
              存续服务 <strong style="color:#8d6238;">${activeCount}</strong> · SOP <strong>${totalSopNodes}</strong> 个节点 · 已完成服务 <strong>${completedCount}</strong>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${(() => {
              const hwList = state.studioData.homeworks || [];
              const pendingHw = hwList.filter(h => !h.status || h.status === 'submitted').length;
              return `<button type="button" class="btn btn-outline btn-sm" id="btnViewHomework">📝 作业批改与待回评价${pendingHw > 0 ? ` <span class="badge badge-red" style="margin-left:4px;">${pendingHw}</span>` : ''}</button>`;
            })()}
            <button type="button" class="btn btn-outline btn-sm" id="btnRefreshSvcMgmt">🔄 刷新</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="filter-bar">
          <div class="pill-tabs" id="smStatusTabs">
            <button type="button" class="pill-tab ${state.svcMgmtTab === 'active' ? 'active' : ''}" data-tab="active">存续服务 (${activeCount})</button>
            <button type="button" class="pill-tab ${state.svcMgmtTab === 'completed' ? 'active' : ''}" data-tab="completed">已完成服务 (${completedCount})</button>
            <button type="button" class="pill-tab ${state.svcMgmtTab === 'all' ? 'active' : ''}" data-tab="all">全部 (${productFiltered.length})</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <input id="smSearch" class="form-control" style="width:190px;padding:6px 10px;font-size:13px;" placeholder="搜索客户姓名/手机号..." value="${escapeHtml(state.svcMgmtSearch)}" />
            <select id="smOwner" class="form-control" style="width:auto;padding:6px 10px;font-size:13px;">
              <option value="">负责人：全部</option>
              ${owners.map(o => `<option value="${escapeHtml(o)}" ${state.svcMgmtOwner === o ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('')}
            </select>
            <select id="smStar" class="form-control" style="width:auto;padding:6px 10px;font-size:13px;">
              <option value="">星级：全部</option>
              ${[5, 4, 3, 2, 1].map(s => `<option value="${s}" ${String(state.svcMgmtStar) === String(s) ? 'selected' : ''}>${'★'.repeat(s)} (${s}星)</option>`).join('')}
            </select>
            <select id="smStep" class="form-control" style="width:auto;padding:6px 10px;font-size:13px;">
              <option value="0">阶段：全部</option>
              ${WF.DELIVERY_STEPS.map(s => `<option value="${s.step}" ${Number(state.svcMgmtStep) === s.step ? 'selected' : ''}>${s.code} ${s.title}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="btnSmClear">清空</button>
          </div>
        </div>

        <table class="data-table">
          <thead>
            <tr>
              <th>客户 / 行业</th>
              <th>所购产品</th>
              <th>负责人 / 星级</th>
              <th>交付进度（运营线 / 12板块）</th>
              <th>待办 / 评价</th>
              <th>服务状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length === 0 ? '<tr><td colspan="7" style="text-align:center;color:#999;padding:34px;">暂无符合条件的服务单，点击右上角「+ 新建学员建档」开始交付</td></tr>' : filtered.map(p => {
              const st = WF.calcProjectStats(p);
              const done = isProjectCompleted(p);
              const owner = p.ownerName || String(p.consultant || '').split('·')[0].trim() || '主理人';
              const star = Number(p.starLevel || 5);
              let pendingActions = 0;
              (p.sessions || []).forEach(ses => {
                (ses.actionItems || []).forEach(act => { if (!act.done) pendingActions++; });
              });
              return `
                <tr>
                  <td>
                    <div style="font-weight:700;">${escapeHtml(p.name)} <span style="font-size:12px;color:#888;">(${escapeHtml(p.phone)})</span></div>
                    <div style="font-size:12px;color:#7a6f64;">${escapeHtml(p.industry)}</div>
                  </td>
                  <td style="font-size:12.5px;">
                    <strong>${escapeHtml(p.productName || p.type || '陪跑全案')}</strong>
                    <div style="font-size:11px;color:#9a8f84;">启动：${escapeHtml((p.createTime || '').slice(0, 10) || '-')}</div>
                  </td>
                  <td style="font-size:12.5px;">
                    <div>${escapeHtml(owner)}</div>
                    <div style="color:#d99b26;font-size:12px;">${'★'.repeat(star)}${'☆'.repeat(5 - star)}</div>
                  </td>
                  <td>
                    <div style="margin-bottom:4px;"><span class="badge badge-gold">${escapeHtml(p.stepName)}</span> <span style="font-size:11px;color:#7a6f64;">运营线 ${st.pipeDone}/${st.pipeTotal}</span></div>
                    <div>
                      <div class="progress-bar-wrap"><div class="progress-bar-fill" style="width:${st.taskPercent}%"></div></div>
                      <span style="font-size:12px;">${st.taskDone}/${st.taskTotal} (${st.taskPercent}%)</span>
                    </div>
                  </td>
                  <td style="font-size:12px;">
                    <div>${pendingActions > 0 ? `<span style="color:#b46914;font-weight:600;">待交作业 ${pendingActions} 项</span>` : '<span style="color:#227447;">作业已清</span>'}</div>
                    <div style="margin-top:3px;">${st.pendingFeedbackReplies > 0 ? `<span class="badge badge-red">${st.pendingFeedbackReplies} 条评价待回</span>` : '<span style="color:#9a8f84;">评价已响应</span>'}</div>
                  </td>
                  <td>
                    <span class="badge ${done ? 'badge-done' : 'badge-progress'}">${done ? '已完成服务' : '存续服务中'}</span>
                  </td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn btn-primary btn-sm js-sm-cockpit" data-id="${escapeHtml(p.id)}">进入驾驶舱 ›</button>
                    <button type="button" class="btn btn-outline btn-sm js-sm-report" data-id="${escapeHtml(p.id)}">🏆 战报</button>
                    <button type="button" class="btn btn-outline btn-sm js-sm-toggle" data-id="${escapeHtml(p.id)}">${done ? '恢复存续' : '标为完成'}</button>
                    ${ctx.canManageCurrentStudio() ? `<button type="button" class="btn btn-danger btn-sm js-sm-del" data-id="${escapeHtml(p.id)}">删除</button>` : ''}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('smProductSel').addEventListener('change', e => { state.svcMgmtProductFilter = e.target.value; renderServiceManagement(container, ctx); });
    document.getElementById('btnRefreshSvcMgmt').addEventListener('click', () => ctx.refreshCurrentPortal(false));
    document.getElementById('btnViewHomework').addEventListener('click', () => openHomeworkOverviewModal(filtered, ctx));
    container.querySelectorAll('#smStatusTabs .pill-tab').forEach(b => b.addEventListener('click', () => { state.svcMgmtTab = b.dataset.tab; renderServiceManagement(container, ctx); }));
    document.getElementById('smSearch').addEventListener('input', e => { state.svcMgmtSearch = e.target.value; renderServiceManagement(container, ctx); });
    document.getElementById('smOwner').addEventListener('change', e => { state.svcMgmtOwner = e.target.value; renderServiceManagement(container, ctx); });
    document.getElementById('smStar').addEventListener('change', e => { state.svcMgmtStar = e.target.value; renderServiceManagement(container, ctx); });
    document.getElementById('smStep').addEventListener('change', e => { state.svcMgmtStep = Number(e.target.value) || 0; renderServiceManagement(container, ctx); });
    document.getElementById('btnSmClear').addEventListener('click', () => {
      state.svcMgmtProductFilter = ''; state.svcMgmtSearch = ''; state.svcMgmtOwner = ''; state.svcMgmtStar = ''; state.svcMgmtStep = 0; state.svcMgmtTab = 'active';
      renderServiceManagement(container, ctx);
    });
    container.querySelectorAll('.js-sm-cockpit').forEach(b => b.addEventListener('click', () => {
      state.selectedProjectId = b.dataset.id;
      state.view = 'cockpit';
      ctx.renderShell();
    }));
    container.querySelectorAll('.js-sm-report').forEach(b => b.addEventListener('click', () => {
      const hit = projects.find(x => x.id === b.dataset.id);
      if (hit) openStageReportModal(hit, ctx);
    }));
    container.querySelectorAll('.js-sm-toggle').forEach(b => b.addEventListener('click', async () => {
      const hit = projects.find(x => x.id === b.dataset.id);
      if (!hit) return;
      const nextDone = !isProjectCompleted(hit);
      try {
        const res = await API.updateProject(ctx.getActiveTenantId(), hit.id, {
          serviceStatus: nextDone ? 'completed' : 'active',
          status: nextDone ? '已交付结案' : '服务进行中'
        });
        if (res && res.ok) {
          ctx.replaceProjectInState(res.project);
          renderServiceManagement(container, ctx);
          showToast(nextDone ? '已归档至已完成服务' : '已恢复为存续服务');
        }
      } catch (err) { showToast(err.message || '操作失败'); }
    }));
    container.querySelectorAll('.js-sm-del').forEach(b => b.addEventListener('click', () => {
      const hit = projects.find(x => x.id === b.dataset.id);
      ctx.confirmAndDeleteProject(hit);
    }));
  }

  function openHomeworkOverviewModal(projects, ctx, initialFilterProductId = '') {
    const { state, API, escapeHtml, openModal, closeModal, showToast } = ctx;
    const tid = ctx.getActiveTenantId();
    const projectRows = [];
    projects.forEach(p => {
      (p.sessions || []).forEach(ses => {
        if ((ses.clientFeedback || ses.clientRating > 0) && !ses.consultantReply) {
          projectRows.push({ proj: p, kind: '评价待回复', detail: `第 ${ses.sessionNo} 次「${ses.title}」：${ses.clientFeedback || (ses.clientRating + '星评价')}` });
        }
        (ses.actionItems || []).forEach(act => {
          if (!act.done) projectRows.push({ proj: p, kind: '课后作业未完成', detail: `${ses.title} · ${act.text}` });
        });
      });
    });

    let activeTab = ((state.studioData.homeworks || []).length > 0 || initialFilterProductId) ? 'nodes' : 'projects';
    let hwStatusFilter = 'all';
    const hwProdFilter = String(initialFilterProductId || '').trim();

    function renderModalContent() {
      const allHws = (state.studioData.homeworks || []).filter(h => !hwProdFilter || h.productId === hwProdFilter);
      const pendingCount = allHws.filter(h => !h.status || h.status === 'submitted').length;
      const doneCount = allHws.filter(h => h.status === 'reviewed' || h.status === 'returned').length;
      const shownHws = allHws.filter(h => {
        if (hwStatusFilter === 'pending') return !h.status || h.status === 'submitted';
        if (hwStatusFilter === 'done') return h.status === 'reviewed' || h.status === 'returned';
        return true;
      });

      const statusBadge = st => {
        if (st === 'reviewed') return '<span class="badge badge-done">已通过</span>';
        if (st === 'returned') return '<span class="badge badge-red">需修改</span>';
        return '<span class="badge badge-progress">待批改</span>';
      };

      const nodesHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm ${hwStatusFilter === 'all' ? 'btn-primary' : 'btn-outline'} js-hw-filter" data-f="all">全部 (${allHws.length})</button>
            <button type="button" class="btn btn-sm ${hwStatusFilter === 'pending' ? 'btn-primary' : 'btn-outline'} js-hw-filter" data-f="pending">待批改 (${pendingCount})</button>
            <button type="button" class="btn btn-sm ${hwStatusFilter === 'done' ? 'btn-primary' : 'btn-outline'} js-hw-filter" data-f="done">已批改 (${doneCount})</button>
          </div>
          ${hwProdFilter ? '<span style="font-size:12px;color:#8d6238;font-weight:600;">已按当前课程筛选</span>' : ''}
        </div>
        <div style="max-height:420px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;">
          ${shownHws.length === 0
            ? '<div style="text-align:center;color:#7a6f64;padding:28px;">暂无课程节点作业打卡记录</div>'
            : shownHws.map(h => `
              <div style="border:1px solid #e7dfd2;border-radius:10px;padding:12px;background:#faf7f1;" data-hwid="${escapeHtml(h.id)}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                  <div style="font-size:13px;font-weight:700;color:#241e1a;">
                    ${escapeHtml(h.authorName || '学员')}
                    ${h.authorPhone ? `<span style="font-weight:400;color:#7a6f64;font-size:12px;margin-left:6px;">${escapeHtml(h.authorPhone)}</span>` : ''}
                    <span style="margin-left:8px;">${statusBadge(h.status)}</span>
                  </div>
                  <div style="font-size:11.5px;color:#8c8278;">${escapeHtml(h.createTime || '')}</div>
                </div>
                <div style="font-size:12px;color:#8d6238;font-weight:600;margin-bottom:6px;">
                  ${escapeHtml(h.productName || '课程')} · ${escapeHtml(h.stageTitle ? `${h.stageTitle} / ` : '')}${escapeHtml(h.nodeTitle || h.nodeId)}
                </div>
                <div style="background:#fff;border:1px solid #efe7db;border-radius:8px;padding:9px 10px;font-size:12.5px;color:#2e2722;line-height:1.6;margin-bottom:9px;white-space:pre-wrap;">${escapeHtml(h.content || '')}</div>
                <div style="display:grid;grid-template-columns:130px 1fr;gap:8px;align-items:start;">
                  <select class="form-control js-hw-rating" data-id="${escapeHtml(h.id)}" style="padding:6px 8px;font-size:12px;">
                    <option value="5" ${Number(h.reviewRating || 5) === 5 ? 'selected' : ''}>⭐⭐⭐⭐⭐ 5分</option>
                    <option value="4" ${Number(h.reviewRating) === 4 ? 'selected' : ''}>⭐⭐⭐⭐ 4分</option>
                    <option value="3" ${Number(h.reviewRating) === 3 ? 'selected' : ''}>⭐⭐⭐ 3分</option>
                    <option value="2" ${Number(h.reviewRating) === 2 ? 'selected' : ''}>⭐⭐ 2分</option>
                    <option value="1" ${Number(h.reviewRating) === 1 ? 'selected' : ''}>⭐ 1分</option>
                  </select>
                  <textarea class="form-control js-hw-comment" data-id="${escapeHtml(h.id)}" placeholder="填写导师批改评语，保存后学员可在小程序「学习-节点详情」中查看..." style="min-height:54px;padding:6px 9px;font-size:12.5px;">${escapeHtml(h.reviewComment || '')}</textarea>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap;">
                  <div style="font-size:11px;color:#7a6f64;">${h.reviewTime ? `上次批改：${escapeHtml(h.reviewedBy || '导师')} · ${escapeHtml(h.reviewTime)}` : '尚未批改'}</div>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="btn btn-outline btn-sm js-hw-save" data-id="${escapeHtml(h.id)}" data-status="returned">退回修改</button>
                    <button type="button" class="btn btn-primary btn-sm js-hw-save" data-id="${escapeHtml(h.id)}" data-status="reviewed">通过并发送点评</button>
                  </div>
                </div>
              </div>
            `).join('')}
        </div>
      `;

      const projHtml = projectRows.length === 0
        ? '<div style="text-align:center;color:#7a6f64;padding:28px;">当前筛选学员全部陪跑评价与行动清单已处理完毕 ✅</div>'
        : `<div style="max-height:420px;overflow-y:auto;">${projectRows.map(r => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px;border-bottom:1px solid #f0e8dc;">
              <div>
                <div style="font-size:13px;font-weight:700;">${escapeHtml(r.proj.name)} <span class="badge ${r.kind === '评价待回复' ? 'badge-red' : 'badge-progress'}" style="margin-left:6px;">${r.kind}</span></div>
                <div style="font-size:12px;color:#7a6f64;margin-top:3px;">${escapeHtml(r.detail)}</div>
              </div>
              <button type="button" class="btn btn-outline btn-sm js-hw-jump" data-id="${escapeHtml(r.proj.id)}">去处理 ›</button>
            </div>
          `).join('')}</div>`;

      openModal(
        `作业批改与待响应中心`,
        `
          <div style="display:flex;gap:8px;border-bottom:1px solid #efe7db;padding-bottom:10px;margin-bottom:12px;">
            <button type="button" class="btn btn-sm ${activeTab === 'nodes' ? 'btn-primary' : 'btn-outline'} js-hw-tab" data-tab="nodes">📚 课程节点作业批改 (${pendingCount > 0 ? `${pendingCount} 待批` : allHws.length})</button>
            <button type="button" class="btn btn-sm ${activeTab === 'projects' ? 'btn-primary' : 'btn-outline'} js-hw-tab" data-tab="projects">🤝 陪跑待办与评价 (${projectRows.length})</button>
          </div>
          ${activeTab === 'nodes' ? nodesHtml : projHtml}
        `,
        '<button type="button" class="btn btn-outline" id="mCancel">关闭</button>'
      );

      document.getElementById('mCancel').addEventListener('click', closeModal);
      document.querySelectorAll('.js-hw-tab').forEach(b => b.addEventListener('click', () => {
        activeTab = b.dataset.tab;
        renderModalContent();
      }));
      document.querySelectorAll('.js-hw-filter').forEach(b => b.addEventListener('click', () => {
        hwStatusFilter = b.dataset.f;
        renderModalContent();
      }));
      document.querySelectorAll('.js-hw-jump').forEach(b => b.addEventListener('click', () => {
        closeModal();
        state.selectedProjectId = b.dataset.id;
        state.cockpitSubTab = 'sessions';
        state.view = 'cockpit';
        ctx.renderShell();
      }));
      document.querySelectorAll('.js-hw-save').forEach(b => b.addEventListener('click', async () => {
        const hwId = b.dataset.id;
        const status = b.dataset.status || 'reviewed';
        const ratingEl = document.querySelector(`.js-hw-rating[data-id="${hwId}"]`);
        const commentEl = document.querySelector(`.js-hw-comment[data-id="${hwId}"]`);
        const reviewRating = ratingEl ? Number(ratingEl.value) : 5;
        const reviewComment = commentEl ? commentEl.value : '';
        b.disabled = true;
        try {
          const res = await API.reviewHomework(tid, 'review', {
            id: hwId,
            status,
            reviewRating,
            reviewComment
          });
          if (res && res.homework) {
            const list = state.studioData.homeworks || [];
            const idx = list.findIndex(x => x.id === hwId);
            if (idx >= 0) list[idx] = res.homework;
            else list.unshift(res.homework);
            state.studioData.homeworks = list;
          }
          showToast(status === 'returned' ? '已退回修改，评语已同步给学员' : '作业点评已保存，学员可在小程序端查看');
          renderModalContent();
        } catch (err) {
          showToast((err && err.message) || '保存失败');
          b.disabled = false;
        }
      }));
    }

    renderModalContent();
  }

  // ==================== 2. 服务内容：产品管理 ====================
  function renderProductsView(container, ctx) {
    const { state, API, escapeHtml, showToast } = ctx;
    const products = state.studioData.products || [];
    const onlineCount = products.filter(p => p.status === 'online').length;
    const offlineCount = products.filter(p => p.status !== 'online').length;
    const kw = (state.svcProductSearch || '').trim().toLowerCase();

    const filtered = products.filter(p => {
      if (state.svcProductTab === 'online' && p.status !== 'online') return false;
      if (state.svcProductTab === 'offline' && p.status === 'online') return false;
      if (kw && !`${p.name} ${p.category} ${p.summary || ''}`.toLowerCase().includes(kw)) return false;
      return true;
    });

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <h3 style="font-size:16px;">产品管理</h3>
            <div style="font-size:12px;color:#7a6f64;">设计并交付你卖给客户的服务产品（上架后可同步至官网精选及获客引流品）。</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="btnToggleProdView">${state.svcProductViewMode === 'card' ? '☰ 切换至表格' : '☷ 切换至卡片'}</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnNewProduct">+ 新建产品</button>
          </div>
        </div>
        <div class="filter-bar" style="margin-bottom:0;">
          <div class="pill-tabs" id="prodStatusTabs">
            <button type="button" class="pill-tab ${state.svcProductTab === 'online' ? 'active' : ''}" data-tab="online">上架 (${onlineCount})</button>
            <button type="button" class="pill-tab ${state.svcProductTab === 'offline' ? 'active' : ''}" data-tab="offline">下架 (${offlineCount})</button>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <input id="prodSearchInput" class="form-control" style="width:210px;padding:6px 10px;font-size:13px;" placeholder="搜产品名，回车即查" value="${escapeHtml(state.svcProductSearch)}" />
            <button type="button" class="btn btn-outline btn-sm" id="btnProdSearch">搜索</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnProdClear">清空</button>
          </div>
        </div>
      </div>

      ${filtered.length === 0 ? '<div class="card" style="text-align:center;color:#999;padding:42px;">当前分类下暂无产品，点击右上角「+ 新建产品」创建</div>' : (
        state.svcProductViewMode === 'table' ? `
          <div class="card">
            <table class="data-table">
              <thead><tr><th>产品名称</th><th>分类</th><th>售价</th><th>公开发售 / 试看</th><th>交付结构</th><th>上架</th><th>操作</th></tr></thead>
              <tbody>
                ${filtered.map(p => {
                  const st = countProductStats(p);
                  return `
                    <tr>
                      <td>
                        <strong>${escapeHtml(p.name)}</strong>
                        ${p.isLeadMagnet ? '<span class="badge badge-gold" style="margin-left:6px;font-size:11px;">引流品</span>' : ''}
                      </td>
                      <td>${escapeHtml(p.category || '陪跑全案')}</td>
                      <td style="color:#8d6238;font-weight:700;">¥${Number(p.price || 0).toLocaleString()}</td>
                      <td style="font-size:12px;">${p.isPublic ? '公开发售' : '私密发售'} ｜ ${p.allowTrial ? '支持试看' : '不支持试看'}</td>
                      <td style="font-size:12px;">${st.stageCount} 阶段 · ${st.nodeCount} 节点</td>
                      <td>
                        <label class="switch-toggle"><input type="checkbox" class="js-prod-toggle" data-id="${escapeHtml(p.id)}" ${p.status === 'online' ? 'checked' : ''} /><span class="switch-track"></span></label>
                      </td>
                      <td style="white-space:nowrap;">
                        <button type="button" class="btn btn-primary btn-sm js-prod-design" data-id="${escapeHtml(p.id)}">进入设计</button>
                        <button type="button" class="btn btn-outline btn-sm js-prod-edit" data-id="${escapeHtml(p.id)}">编辑</button>
                        ${ctx.canManageCurrentStudio() ? `<button type="button" class="btn btn-danger btn-sm js-prod-del" data-id="${escapeHtml(p.id)}">删除</button>` : ''}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="product-card-grid">
            ${filtered.map(p => {
              const st = countProductStats(p);
              return `
                <div class="product-card">
                  <div>
                    <div class="pc-cover-wrap">
                      ${p.coverUrl
                        ? `<img class="pc-cover-img" src="${escapeHtml(p.coverUrl)}" alt="${escapeHtml(p.name)}" />`
                        : `<div class="pc-cover-placeholder"><span>${escapeHtml((p.category || p.name || '课').slice(0, 2))}</span></div>`}
                      <span class="badge ${p.status === 'online' ? 'badge-done' : 'badge-pending'} pc-cover-badge">${p.status === 'online' ? '已上架' : '已下架'}</span>
                    </div>
                    <div class="pc-head">
                      <div>
                        <div class="pc-title">${escapeHtml(p.name)}</div>
                        <div class="pc-price">${Number(p.price || 0) > 0 ? `¥${Number(p.price).toLocaleString()}` : '免费'}</div>
                      </div>
                    </div>
                    <div style="font-size:12px;color:#7a6f64;margin-bottom:10px;min-height:36px;">${escapeHtml(p.summary || '暂无简介')}</div>
                    <div class="pc-meta-grid">
                      <div>公开：<strong>${p.isPublic ? '公开发售' : '私密发售'}</strong></div>
                      <div>试看：<strong>${p.allowTrial ? '支持' : '不支持'}</strong></div>
                      <div>目录：<strong>${st.stageCount} 阶段 / ${st.nodeCount} 节点</strong></div>
                      <div>引流：<strong>${p.isLeadMagnet ? '已设为引流课' : '常规产品'}</strong></div>
                    </div>
                  </div>
                  <div class="pc-actions">
                    <label class="switch-toggle">
                      <input type="checkbox" class="js-prod-toggle" data-id="${escapeHtml(p.id)}" ${p.status === 'online' ? 'checked' : ''} />
                      <span class="switch-track"></span>
                      <span>上架</span>
                    </label>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      ${(() => {
                        const cnt = (state.studioData.homeworks || []).filter(h => h.productId === p.id).length;
                        return cnt > 0 ? `<button type="button" class="btn btn-outline btn-sm js-prod-hw" data-id="${escapeHtml(p.id)}">📝 作业 (${cnt})</button>` : '';
                      })()}
                      <button type="button" class="btn btn-primary btn-sm js-prod-design" data-id="${escapeHtml(p.id)}">进入设计</button>
                      <button type="button" class="btn btn-outline btn-sm js-prod-edit" data-id="${escapeHtml(p.id)}">编辑</button>
                      ${ctx.canManageCurrentStudio() ? `<button type="button" class="btn btn-danger btn-sm js-prod-del" data-id="${escapeHtml(p.id)}">删除</button>` : ''}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `
      )}
    `;

    document.getElementById('btnNewProduct').addEventListener('click', () => openProductModal(null, ctx));
    document.getElementById('btnToggleProdView').addEventListener('click', () => {
      state.svcProductViewMode = state.svcProductViewMode === 'card' ? 'table' : 'card';
      renderProductsView(container, ctx);
    });
    container.querySelectorAll('#prodStatusTabs .pill-tab').forEach(b => b.addEventListener('click', () => {
      state.svcProductTab = b.dataset.tab;
      renderProductsView(container, ctx);
    }));
    const searchEl = document.getElementById('prodSearchInput');
    const doSearch = () => { state.svcProductSearch = searchEl.value; renderProductsView(container, ctx); };
    document.getElementById('btnProdSearch').addEventListener('click', doSearch);
    searchEl.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });
    document.getElementById('btnProdClear').addEventListener('click', () => { state.svcProductSearch = ''; renderProductsView(container, ctx); });

    container.querySelectorAll('.js-prod-toggle').forEach(inp => inp.addEventListener('change', async () => {
      try {
        const res = await API.manageProduct(ctx.getActiveTenantId(), 'toggleStatus', { id: inp.dataset.id });
        if (res && res.product) replaceProductInState(state, res.product);
        ctx.renderShell();
        showToast(res.product.status === 'online' ? '产品已上架' : '产品已下架');
      } catch (err) { showToast(err.message); }
    }));
    container.querySelectorAll('.js-prod-hw').forEach(btn => btn.addEventListener('click', () => {
      openHomeworkOverviewModal(state.studioData.projects || [], ctx, btn.dataset.id);
    }));
    container.querySelectorAll('.js-prod-design').forEach(btn => btn.addEventListener('click', () => enterProductDesigner(btn.dataset.id, ctx)));
    container.querySelectorAll('.js-prod-edit').forEach(btn => btn.addEventListener('click', () => {
      const hit = products.find(p => p.id === btn.dataset.id);
      if (hit) openProductModal(hit, ctx);
    }));
    container.querySelectorAll('.js-prod-del').forEach(btn => btn.addEventListener('click', async () => {
      const hit = products.find(p => p.id === btn.dataset.id);
      if (!hit || !confirm(`确认删除产品「${hit.name}」吗？`)) return;
      try {
        await API.manageProduct(ctx.getActiveTenantId(), 'delete', { id: hit.id });
        state.studioData.products = products.filter(x => x.id !== hit.id);
        ctx.renderShell();
        showToast('产品已删除');
      } catch (err) { showToast(err.message); }
    }));
  }

  function openImageCropperModal(ctx, initialUrl, onDone) {
    const { API, openModal, closeModal, showToast } = ctx;
    const VIEW_W = 300;
    const VIEW_H = 240; // 5:4 比例
    let loadedImg = null;
    let zoom = 1;
    let offsetX = 0;
    let offsetY = 0;
    let dragging = false;
    let startX = 0;
    let startY = 0;

    openModal(
      '裁剪图片',
      `
        <div class="cropper-wrap">
          <div class="cropper-side-actions">
            <input type="file" id="cropFileInp" accept="image/png,image/bmp,image/jpeg,image/jpg,image/gif" style="display:none;" />
            <button type="button" class="btn btn-outline btn-sm" id="btnPickCropFile">选取文件</button>
            <div style="font-size:11.5px;color:#7a6f64;margin-top:8px;line-height:1.5;">建议尺寸 750 × 600px（5:4）<br/>支持拖动与缩放调整构图</div>
          </div>
          <div class="cropper-main">
            <div class="cropper-stage">
              <canvas id="cropCanvas" width="${VIEW_W}" height="${VIEW_H}" class="cropper-canvas"></canvas>
              <div class="cropper-empty-tip" id="cropEmptyTip">${initialUrl ? '正在载入当前封面...' : '点击左侧「选取文件」上传封面图'}</div>
            </div>
            <div class="cropper-controls">
              <span style="font-size:12px;color:#6e6257;">缩放</span>
              <input type="range" id="cropZoomRange" min="1" max="3" step="0.05" value="1" style="flex:1;" />
            </div>
            <div class="cropper-rules">
              <div>图片格式必须为：png,bmp,jpeg,jpg,gif；建议使用png格式图片，以保持最佳效果；</div>
              <div>图片不允许涉及政治敏感与色情;</div>
            </div>
          </div>
        </div>
      `,
      '<button type="button" class="btn btn-outline" id="mCropCancel">取消</button><button type="button" class="btn btn-primary" id="mCropOk">确定</button>'
    );

    const canvas = document.getElementById('cropCanvas');
    const cctx = canvas.getContext('2d');
    const tipEl = document.getElementById('cropEmptyTip');
    const zoomInp = document.getElementById('cropZoomRange');

    function drawPreview() {
      cctx.clearRect(0, 0, VIEW_W, VIEW_H);
      if (!loadedImg) return;
      const baseScale = Math.max(VIEW_W / loadedImg.width, VIEW_H / loadedImg.height);
      const scale = baseScale * zoom;
      const drawW = loadedImg.width * scale;
      const drawH = loadedImg.height * scale;
      const cx = (VIEW_W - drawW) / 2 + offsetX;
      const cy = (VIEW_H - drawH) / 2 + offsetY;
      cctx.drawImage(loadedImg, cx, cy, drawW, drawH);
    }

    function loadSrc(src) {
      if (!src) return;
      const img = new Image();
      if (/^https?:\/\//i.test(src)) img.crossOrigin = 'anonymous';
      img.onload = () => {
        loadedImg = img;
        zoom = 1;
        offsetX = 0;
        offsetY = 0;
        zoomInp.value = '1';
        if (tipEl) tipEl.style.display = 'none';
        drawPreview();
      };
      img.onerror = () => {
        if (tipEl) {
          tipEl.style.display = 'flex';
          tipEl.textContent = '请点击左侧「选取文件」选择本地图片裁剪';
        }
      };
      img.src = src;
    }

    if (initialUrl) loadSrc(initialUrl);

    document.getElementById('btnPickCropFile').addEventListener('click', () => document.getElementById('cropFileInp').click());
    document.getElementById('cropFileInp').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = ev => loadSrc(ev.target.result);
      reader.readAsDataURL(f);
    });
    zoomInp.addEventListener('input', () => { zoom = Number(zoomInp.value) || 1; drawPreview(); });
    canvas.addEventListener('mousedown', e => { if (!loadedImg) return; dragging = true; startX = e.clientX; startY = e.clientY; });
    window.addEventListener('mousemove', e => {
      if (!dragging || !loadedImg) return;
      offsetX += (e.clientX - startX);
      offsetY += (e.clientY - startY);
      startX = e.clientX;
      startY = e.clientY;
      drawPreview();
    });
    window.addEventListener('mouseup', () => { dragging = false; });

    document.getElementById('mCropCancel').addEventListener('click', closeModal);
    document.getElementById('mCropOk').addEventListener('click', async () => {
      if (!loadedImg) { showToast('请先选取图片文件'); return; }
      const outCanvas = document.createElement('canvas');
      outCanvas.width = 750;
      outCanvas.height = 600;
      const octx = outCanvas.getContext('2d');
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, 750, 600);
      const baseScale = Math.max(750 / loadedImg.width, 600 / loadedImg.height);
      const scale = baseScale * zoom;
      const ratio = 750 / VIEW_W;
      const drawW = loadedImg.width * scale;
      const drawH = loadedImg.height * scale;
      const cx = (750 - drawW) / 2 + offsetX * ratio;
      const cy = (600 - drawH) / 2 + offsetY * ratio;
      octx.drawImage(loadedImg, cx, cy, drawW, drawH);
      const btnOk = document.getElementById('mCropOk');
      btnOk.disabled = true;
      btnOk.textContent = '上传中...';
      try {
        const { res, dataUrl } = await uploadCanvasWithRetry(ctx, outCanvas, 'product_covers', 'cover.jpg');
        closeModal();
        if (onDone) onDone({ url: (res && res.url) || dataUrl, fileId: (res && res.fileId) || '' });
        showToast('封面已裁剪并上传');
      } catch (err) {
        btnOk.disabled = false;
        btnOk.textContent = '确定';
        showToast(err.message || '上传失败');
      }
    });
  }

  function compressCanvasToBudget(srcCanvas, maxBytes = 85000) {
    const scales = [1, 0.84, 0.7, 0.56, 0.44];
    const qualities = [0.82, 0.72, 0.62, 0.52, 0.42, 0.34];
    let best = '';
    for (let si = 0; si < scales.length; si += 1) {
      const sc = scales[si];
      let target = srcCanvas;
      if (sc < 1) {
        target = document.createElement('canvas');
        target.width = Math.max(120, Math.round(srcCanvas.width * sc));
        target.height = Math.max(120, Math.round(srcCanvas.height * sc));
        const tctx = target.getContext('2d');
        tctx.fillStyle = '#ffffff';
        tctx.fillRect(0, 0, target.width, target.height);
        tctx.drawImage(srcCanvas, 0, 0, target.width, target.height);
      }
      for (let qi = 0; qi < qualities.length; qi += 1) {
        const out = target.toDataURL('image/jpeg', qualities[qi]);
        best = out;
        if (out.length <= maxBytes) return out;
      }
    }
    return best;
  }

  async function uploadCanvasWithRetry(ctx, srcCanvas, folder, fileName) {
    const { API } = ctx;
    const tid = ctx.getActiveTenantId();
    let dataUrl = compressCanvasToBudget(srcCanvas, 85000);
    try {
      const res = await API.uploadImage(tid, { base64: dataUrl, folder, fileName });
      return { res, dataUrl };
    } catch (err) {
      const msg = String((err && err.message) || '');
      if (/413|too large|payload|过大/i.test(msg)) {
        dataUrl = compressCanvasToBudget(srcCanvas, 52000);
        const res = await API.uploadImage(tid, { base64: dataUrl, folder, fileName });
        return { res, dataUrl };
      }
      throw err;
    }
  }

  function pickAndUploadSimpleImage(ctx, folder, fileName, onDone) {
    const { showToast } = ctx;
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/png,image/bmp,image/jpeg,image/jpg,image/gif';
    inp.onchange = () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = async () => {
          const maxSide = 900;
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * scale));
          c.height = Math.max(1, Math.round(img.height * scale));
          const x = c.getContext('2d');
          x.fillStyle = '#ffffff';
          x.fillRect(0, 0, c.width, c.height);
          x.drawImage(img, 0, 0, c.width, c.height);
          try {
            const { res, dataUrl } = await uploadCanvasWithRetry(ctx, c, folder, fileName);
            if (onDone) onDone({ url: (res && res.url) || dataUrl, fileId: (res && res.fileId) || '' });
            showToast('图片上传成功');
          } catch (err) {
            showToast(err.message || '图片上传失败');
          }
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(f);
    };
    inp.click();
  }

  function formatTierLabel(t) {
    const pText = t && t.chargeType === 'paid' ? `¥${Number(t.price || 0)}` : '免费';
    const vText = t && t.validityType === 'custom' ? `${Number(t.validityDays || 1)}天` : '长期有效';
    return `${pText} / ${vText}`;
  }

  function openPriceTierModal(titleText, existingTier, ctx, onSave) {
    const { escapeHtml, openModal, closeModal, showToast } = ctx;
    const tier = existingTier
      ? { ...existingTier }
      : { id: 'PRC-' + Date.now().toString(36), chargeType: 'free', price: 9.9, validityType: 'long', validityDays: 1, agreement: '' };

    function paintBody() {
      const box = document.getElementById('priceTierModalBody');
      if (!box) return;
      box.innerHTML = `
        <div class="tier-modal-notice">ℹ️ 添加后，需点击抽屉【下一步/确定】按钮方可生效。</div>
        <div class="tier-form-row">
          <span class="tier-form-lbl">收费方式</span>
          <div style="flex:1;">
            <div style="display:flex;gap:18px;align-items:center;">
              <label class="radio-inline"><input type="radio" name="ptCharge" value="free" ${tier.chargeType === 'free' ? 'checked' : ''} /> 免费</label>
              <label class="radio-inline"><input type="radio" name="ptCharge" value="paid" ${tier.chargeType === 'paid' ? 'checked' : ''} /> 付费</label>
            </div>
            ${tier.chargeType === 'paid' ? `
              <div class="price-input-prefix" style="margin-top:10px;">
                <span>￥</span>
                <input id="ptPriceVal" type="number" min="0" step="0.01" class="form-control" placeholder="价格" value="${Number(tier.price || 0)}" />
              </div>
            ` : ''}
          </div>
        </div>
        <div class="tier-form-row">
          <span class="tier-form-lbl">有效期</span>
          <div style="flex:1;">
            <div class="segmented-pill-group">
              <button type="button" class="seg-pill ${tier.validityType === 'long' ? 'active' : ''} js-pt-val" data-v="long">长期有效</button>
              <button type="button" class="seg-pill ${tier.validityType === 'custom' ? 'active' : ''} js-pt-val" data-v="custom">自定义</button>
            </div>
            ${tier.validityType === 'custom' ? `
              <div style="display:flex;align-items:center;gap:8px;margin-top:10px;">
                <div class="num-stepper">
                  <button type="button" id="ptDayMinus">−</button>
                  <input id="ptDayVal" type="number" min="1" value="${Math.max(1, Number(tier.validityDays || 1))}" />
                  <button type="button" id="ptDayPlus">+</button>
                </div>
                <span style="font-size:12.5px;color:#5c5249;">天</span>
              </div>
            ` : ''}
          </div>
        </div>
        <div class="tier-form-row" style="margin-bottom:0;">
          <span class="tier-form-lbl">使用协议</span>
          <div style="flex:1;">
            <select id="ptAgree" class="form-control">
              <option value="" ${!tier.agreement ? 'selected' : ''}>请选择</option>
              <option value="standard" ${tier.agreement === 'standard' ? 'selected' : ''}>平台标准咨询服务协议</option>
              <option value="nda" ${tier.agreement === 'nda' ? 'selected' : ''}>高净值商业保密与交付协议</option>
            </select>
          </div>
        </div>
      `;
      box.querySelectorAll('input[name="ptCharge"]').forEach(r => r.addEventListener('change', () => {
        tier.chargeType = r.value;
        paintBody();
      }));
      const pInp = document.getElementById('ptPriceVal');
      if (pInp) pInp.addEventListener('input', () => { tier.price = Math.max(0, Number(pInp.value) || 0); });
      box.querySelectorAll('.js-pt-val').forEach(b => b.addEventListener('click', () => {
        tier.validityType = b.dataset.v;
        paintBody();
      }));
      const dInp = document.getElementById('ptDayVal');
      if (dInp) {
        dInp.addEventListener('input', () => { tier.validityDays = Math.max(1, Math.floor(Number(dInp.value) || 1)); });
        document.getElementById('ptDayMinus').addEventListener('click', () => { tier.validityDays = Math.max(1, (Number(tier.validityDays) || 1) - 1); dInp.value = tier.validityDays; });
        document.getElementById('ptDayPlus').addEventListener('click', () => { tier.validityDays = (Number(tier.validityDays) || 1) + 1; dInp.value = tier.validityDays; });
      }
      const aSel = document.getElementById('ptAgree');
      if (aSel) aSel.addEventListener('change', () => { tier.agreement = aSel.value; });
    }

    openModal(
      escapeHtml(titleText),
      '<div id="priceTierModalBody"></div>',
      '<button type="button" class="btn btn-outline" id="ptCancel">取消</button><button type="button" class="btn btn-primary" id="ptConfirm">确定</button>'
    );
    paintBody();
    document.getElementById('ptCancel').addEventListener('click', closeModal);
    document.getElementById('ptConfirm').addEventListener('click', () => {
      if (tier.chargeType === 'paid' && Number(tier.price) <= 0) {
        showToast('付费档位请填写大于 0 的价格');
        return;
      }
      closeModal();
      onSave(tier);
    });
  }

  function openProductModal(existing, ctx, forceLeadMagnet) {
    const isEdit = !!existing;
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    const currentUser = (state.studioData && state.studioData.user) || {};
    const defaultOwner = (currentUser && currentUser.name) || (state.studioData && state.studioData.tenant && state.studioData.tenant.mentorName) || '主理人';
    const staffOptions = Array.from(new Set(
      [defaultOwner]
        .concat(((state.studioData && state.studioData.staffUsers) || []).map(s => s.name))
        .concat(isEdit && existing.ownerName ? [existing.ownerName] : [])
        .filter(Boolean)
    ));

    const initialFirstPrices = (isEdit && Array.isArray(existing.firstPrices) && existing.firstPrices.length)
      ? JSON.parse(JSON.stringify(existing.firstPrices))
      : (isEdit ? [{
        id: 'PRC-INIT',
        chargeType: Number(existing.price || 0) > 0 ? 'paid' : 'free',
        price: Math.max(0, Number(existing.price) || 0),
        validityType: 'long',
        validityDays: 0,
        agreement: ''
      }] : []);

    const draft = {
      id: isEdit ? existing.id : '',
      step: 1,
      fullscreen: false,
      detailOpen: !!(isEdit && (existing.showDetailInIntro || existing.detailContent)),
      coverUrl: (isEdit && existing.coverUrl) || '',
      coverFileId: (isEdit && existing.coverFileId) || '',
      name: (isEdit && existing.name) || '',
      summary: (isEdit && existing.summary) || '',
      catalogPublic: isEdit ? existing.catalogPublic !== false : false,
      forbidExpiredWatch: isEdit ? !!existing.forbidExpiredWatch : false,
      firstPrices: initialFirstPrices,
      renewPrices: (isEdit && Array.isArray(existing.renewPrices)) ? JSON.parse(JSON.stringify(existing.renewPrices)) : [],
      showDetailInIntro: isEdit ? !!existing.showDetailInIntro : false,
      detailContent: (isEdit && existing.detailContent) || '',
      ownerName: (isEdit && existing.ownerName) || defaultOwner,
      status: (isEdit && existing.status) || 'online',
      isPublic: isEdit ? existing.isPublic !== false : true,
      allowTrial: isEdit ? !!existing.allowTrial : false,
      trialStageId: (isEdit && existing.trialStageId) || '',
      trialCount: Math.max(1, Number(isEdit && existing.trialCount) || 1),
      postPayQrUrl: (isEdit && existing.postPayQrUrl) || '',
      postPayQrFileId: (isEdit && existing.postPayQrFileId) || '',
      postPayGuideText: (isEdit && existing.postPayGuideText) || '',
      sharePosterUrl: (isEdit && existing.sharePosterUrl) || '',
      sharePosterFileId: (isEdit && existing.sharePosterFileId) || '',
      category: (isEdit && existing.category) || (forceLeadMagnet ? '引流课' : '陪跑全案'),
      isLeadMagnet: !!(forceLeadMagnet || (isEdit && existing.isLeadMagnet))
    };

    const existingDrawer = document.getElementById('productDrawerMask');
    if (existingDrawer) existingDrawer.remove();
    const mask = document.createElement('div');
    mask.id = 'productDrawerMask';
    mask.className = 'drawer-mask';
    document.body.appendChild(mask);

    function closeDrawer() {
      mask.remove();
    }

    function needsRenewRequired() {
      if (!draft.firstPrices.length) return true;
      return !draft.firstPrices.some(t => t.validityType === 'long');
    }

    function syncDetailFromDom() {
      const editorEl = mask.querySelector('#dpDetailEditor');
      if (editorEl) draft.detailContent = editorEl.innerHTML;
    }

    function renderDrawer() {
      const stages = (isEdit && Array.isArray(existing.stages)) ? existing.stages : [];
      const renewRequired = needsRenewRequired();

      mask.innerHTML = `
        <div class="drawer-panel ${draft.fullscreen ? 'fullscreen' : ''}">
          <div class="drawer-head">
            <strong style="font-size:17px;">${isEdit ? '编辑产品' : '添加产品'}</strong>
            <div style="display:flex;align-items:center;gap:10px;">
              <button type="button" class="drawer-icon-btn" id="dpToggleFull" title="${draft.fullscreen ? '退出全屏' : '最大化'}">${draft.fullscreen ? '🗗' : '⛶'}</button>
              <button type="button" class="drawer-icon-btn" id="dpClose" title="关闭">×</button>
            </div>
          </div>

          <div class="drawer-stepper">
            <button type="button" class="step-pill ${draft.step === 1 ? 'active' : 'done'} js-dp-step" data-step="1">
              <span class="step-num-dot">${draft.step === 2 ? '✓' : '1'}</span><span>基本信息</span>
            </button>
            <div class="step-line"></div>
            <button type="button" class="step-pill ${draft.step === 2 ? 'active' : (isEdit ? 'done' : '')} js-dp-step" data-step="2">
              <span class="step-num-dot">${isEdit && draft.step === 1 ? '✓' : '2'}</span><span>运营配置</span>
            </button>
          </div>

          <div class="drawer-body">
            ${draft.step === 1 ? `
              <div class="drawer-row">
                <div class="drawer-lbl">封面：</div>
                <div class="drawer-ctrl">
                  <div class="cover-upload-box" id="dpCoverBox">
                    ${draft.coverUrl ? `
                      <img src="${escapeHtml(draft.coverUrl)}" class="cover-upload-preview" alt="产品封面" />
                      <span class="cover-replace-tip">点击更换封面</span>
                    ` : `
                      <div class="cover-upload-empty">
                        <div style="font-size:24px;color:#8d6238;margin-bottom:4px;">☁</div>
                        <div style="font-size:13px;color:#241e1a;font-weight:600;">点击上传封面</div>
                        <div style="font-size:11px;color:#a29688;margin-top:2px;">*建议尺寸750 X 600px</div>
                      </div>
                    `}
                  </div>
                </div>
              </div>

              <div class="drawer-row">
                <div class="drawer-lbl"><span class="req-star">*</span> 产品名称：</div>
                <div class="drawer-ctrl">
                  <div class="input-counter-wrap">
                    <input id="dpName" class="form-control" maxlength="20" value="${escapeHtml(draft.name)}" />
                    <span class="input-counter" id="dpNameCnt">${draft.name.length}/20</span>
                  </div>
                </div>
              </div>

              <div class="drawer-row">
                <div class="drawer-lbl"><span class="req-star">*</span> 产品简介：</div>
                <div class="drawer-ctrl">
                  <div class="textarea-counter-wrap">
                    <textarea id="dpSummary" class="form-control" maxlength="250" style="min-height:92px;">${escapeHtml(draft.summary)}</textarea>
                    <span class="textarea-counter" id="dpSumCnt">${draft.summary.length}/250</span>
                  </div>
                  <div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:10px;">
                    <label class="chk-inline" title="勾选后，目录将会在产品介绍页对外展示">
                      <input type="checkbox" id="dpCatalogPublic" ${draft.catalogPublic ? 'checked' : ''} /> 目录公开可见
                    </label>
                    <label class="chk-inline" title="过期后不允许观看已购内容，需续费后方可继续学习">
                      <input type="checkbox" id="dpForbidExpired" ${draft.forbidExpiredWatch ? 'checked' : ''} /> 过期禁止观看已购内容
                    </label>
                  </div>
                </div>
              </div>

              <div class="drawer-row">
                <div class="drawer-lbl"><span class="req-star">*</span> 首购价格：</div>
                <div class="drawer-ctrl">
                  ${draft.firstPrices.map((t, idx) => `
                    <div class="price-tier-row">
                      <span>⋮⋮ ${escapeHtml(formatTierLabel(t))}</span>
                      <div style="display:flex;gap:8px;">
                        <button type="button" class="mini-icon-btn js-tier-edit" data-kind="first" data-idx="${idx}">✎</button>
                        <button type="button" class="mini-icon-btn js-tier-del" data-kind="first" data-idx="${idx}">🗑</button>
                      </div>
                    </div>
                  `).join('')}
                  <button type="button" class="add-tier-btn" id="dpAddFirstPrice">+ 添加价格</button>
                </div>
              </div>

              <div class="drawer-row">
                <div class="drawer-lbl">${renewRequired ? '<span class="req-star">*</span> ' : ''}续费价格：</div>
                <div class="drawer-ctrl">
                  ${draft.renewPrices.map((t, idx) => `
                    <div class="price-tier-row">
                      <span>⋮⋮ ${escapeHtml(formatTierLabel(t))}</span>
                      <div style="display:flex;gap:8px;">
                        <button type="button" class="mini-icon-btn js-tier-edit" data-kind="renew" data-idx="${idx}">✎</button>
                        <button type="button" class="mini-icon-btn js-tier-del" data-kind="renew" data-idx="${idx}">🗑</button>
                      </div>
                    </div>
                  `).join('')}
                  <button type="button" class="add-tier-btn" id="dpAddRenewPrice">+ 添加价格</button>
                </div>
              </div>

              <div class="drawer-row" style="margin-bottom:0;">
                <div class="drawer-lbl">详细介绍：</div>
                <div class="drawer-ctrl">
                  <button type="button" class="btn btn-outline btn-sm" id="dpToggleDetail">${draft.detailOpen ? '收起编辑器 ▴' : '展开编辑器 ▾'}</button>
                  ${draft.detailOpen ? `
                    <div class="rich-editor-box">
                      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-bottom:1px solid #ede5d8;background:#faf7f1;">
                        <span style="font-size:12px;color:#5c5249;font-weight:600;">是否在产品介绍页呈现</span>
                        <label class="switch-toggle"><input type="checkbox" id="dpShowDetail" ${draft.showDetailInIntro ? 'checked' : ''} /><span class="switch-track"></span></label>
                      </div>
                      <div class="rich-toolbar">
                        <button type="button" class="js-rich-cmd" data-cmd="formatBlock" data-val="h2">H2</button>
                        <button type="button" class="js-rich-cmd" data-cmd="bold"><b>B</b></button>
                        <button type="button" class="js-rich-cmd" data-cmd="underline"><u>U</u></button>
                        <button type="button" class="js-rich-cmd" data-cmd="italic"><i>I</i></button>
                        <button type="button" class="js-rich-cmd" data-cmd="insertUnorderedList">• 列表</button>
                        <button type="button" class="js-rich-cmd" data-cmd="justifyLeft">左对齐</button>
                        <button type="button" class="js-rich-cmd" data-cmd="justifyCenter">居中</button>
                      </div>
                      <div id="dpDetailEditor" class="rich-editable" contenteditable="true" data-placeholder="请输入内容...">${draft.detailContent || ''}</div>
                    </div>
                  ` : ''}
                </div>
              </div>
            ` : `
              <div class="drawer-row">
                <div class="drawer-lbl"><span class="req-star">*</span> 产品负责人：</div>
                <div class="drawer-ctrl">
                  <select id="dpOwner" class="form-control">
                    ${staffOptions.map(n => `<option value="${escapeHtml(n)}" ${draft.ownerName === n ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}
                  </select>
                </div>
              </div>

              <div class="drawer-row">
                <div class="drawer-lbl">是否上架：</div>
                <div class="drawer-ctrl">
                  <div style="display:flex;align-items:center;gap:20px;margin-bottom:10px;">
                    <label class="switch-toggle"><input type="checkbox" id="dpOnline" ${draft.status === 'online' ? 'checked' : ''} /><span class="switch-track"></span></label>
                    <label class="chk-inline" title="公开发售：所有用户可直接购买"><input type="checkbox" id="dpPublic" ${draft.isPublic ? 'checked' : ''} /> 公开发售</label>
                  </div>
                  <div class="trial-sub-box">
                    <div style="display:flex;align-items:center;gap:14px;">
                      <span style="font-size:12.5px;color:#5c5249;font-weight:600;">支持试看</span>
                      <label class="switch-toggle"><input type="checkbox" id="dpTrial" ${draft.allowTrial ? 'checked' : ''} /><span class="switch-track"></span></label>
                    </div>
                    ${draft.allowTrial ? `
                      <div class="two-col-grid" style="margin-top:12px;">
                        <div class="form-group" style="margin-bottom:0;">
                          <label class="form-label">试看范围</label>
                          <select id="dpTrialStage" class="form-control">
                            <option value="">${stages.length ? '全部前 N 节' : '暂无章节（请在进入设计中编排）'}</option>
                            ${stages.map(st => `<option value="${escapeHtml(st.id)}" ${draft.trialStageId === st.id ? 'selected' : ''}>${escapeHtml(st.title)}</option>`).join('')}
                          </select>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                          <label class="form-label">试看数量（节）</label>
                          <input id="dpTrialCount" type="number" min="1" max="1000" class="form-control" value="${draft.trialCount}" />
                        </div>
                      </div>
                    ` : ''}
                  </div>
                </div>
              </div>

              <div class="drawer-row">
                <div class="drawer-lbl">付款后显示：</div>
                <div class="drawer-ctrl">
                  <div style="display:flex;align-items:flex-end;gap:12px;margin-bottom:10px;">
                    <div class="qr-upload-box" id="dpQrBox">
                      ${draft.postPayQrUrl ? `<img src="${escapeHtml(draft.postPayQrUrl)}" style="width:100%;height:100%;object-fit:cover;border-radius:8px;" />` : '<span>+<br/>上传二维码</span>'}
                    </div>
                    <div style="font-size:12px;color:#7a6f64;">
                      <span>用户付款后展示</span>
                      <button type="button" class="btn btn-outline btn-sm" id="dpPreviewQr" style="margin-left:8px;padding:3px 10px;">预览</button>
                    </div>
                  </div>
                  <div class="input-counter-wrap">
                    <input id="dpGuideText" class="form-control" maxlength="20" ${draft.postPayQrUrl ? '' : 'disabled'} placeholder="请输入引导文案" value="${escapeHtml(draft.postPayGuideText)}" />
                    <span class="input-counter" id="dpGuideCnt">${draft.postPayGuideText.length}/20</span>
                  </div>
                </div>
              </div>

              <div class="drawer-row">
                <div class="drawer-lbl">分享海报：</div>
                <div class="drawer-ctrl">
                  <div class="qr-upload-box" id="dpPosterBox">
                    ${draft.sharePosterUrl ? `<img src="${escapeHtml(draft.sharePosterUrl)}" style="width:100%;height:100%;object-fit:cover;border-radius:8px;" />` : '<span>+<br/>自定义模板</span>'}
                  </div>
                  <div style="font-size:11.5px;color:#7a6f64;margin-top:6px;">可在「获客 → 引流品 → 课程」处获取分享海报与推广链接</div>
                </div>
              </div>

              <div class="drawer-row" style="margin-bottom:0;">
                <div class="drawer-lbl">引流设置：</div>
                <div class="drawer-ctrl">
                  <label class="chk-inline"><input type="checkbox" id="dpLeadMagnet" ${draft.isLeadMagnet ? 'checked' : ''} /> 同步加入「获客 → 引流品 → 课程」</label>
                </div>
              </div>
            `}
          </div>

          <div class="drawer-footer">
            ${draft.step === 1 ? `
              <button type="button" class="btn btn-outline" id="dpCancel">取消</button>
              <button type="button" class="btn btn-primary" id="dpNext">下一步</button>
            ` : `
              <button type="button" class="btn btn-outline" id="dpPrev">上一步</button>
              <button type="button" class="btn btn-primary" id="dpSubmit">确定</button>
            `}
          </div>
        </div>
      `;

      mask.addEventListener('click', e => { if (e.target === mask) closeDrawer(); });
      document.getElementById('dpClose').addEventListener('click', closeDrawer);
      document.getElementById('dpToggleFull').addEventListener('click', () => {
        syncDetailFromDom();
        draft.fullscreen = !draft.fullscreen;
        renderDrawer();
      });

      function validateStep1() {
        syncDetailFromDom();
        if (!draft.name.trim()) { showToast('请填写产品名称'); return false; }
        if (!draft.summary.trim()) { showToast('请填写产品简介'); return false; }
        if (!draft.firstPrices.length) { showToast('请至少添加一条首购价格'); return false; }
        if (needsRenewRequired() && !draft.renewPrices.length) { showToast('首购非长期有效时请添加续费价格'); return false; }
        return true;
      }

      mask.querySelectorAll('.js-dp-step').forEach(b => b.addEventListener('click', () => {
        const target = Number(b.dataset.step);
        if (target === draft.step) return;
        if (target === 2 && !validateStep1()) return;
        draft.step = target;
        renderDrawer();
      }));

      if (draft.step === 1) {
        document.getElementById('dpCoverBox').addEventListener('click', () => {
          openImageCropperModal(ctx, draft.coverUrl, ({ url, fileId }) => {
            draft.coverUrl = url;
            draft.coverFileId = fileId;
            renderDrawer();
          });
        });
        const nameInp = document.getElementById('dpName');
        const nameCnt = document.getElementById('dpNameCnt');
        nameInp.addEventListener('input', () => {
          draft.name = nameInp.value.slice(0, 20);
          if (nameCnt) nameCnt.textContent = `${draft.name.length}/20`;
        });
        const sumInp = document.getElementById('dpSummary');
        const sumCnt = document.getElementById('dpSumCnt');
        sumInp.addEventListener('input', () => {
          draft.summary = sumInp.value.slice(0, 250);
          if (sumCnt) sumCnt.textContent = `${draft.summary.length}/250`;
        });
        document.getElementById('dpCatalogPublic').addEventListener('change', e => { draft.catalogPublic = e.target.checked; });
        document.getElementById('dpForbidExpired').addEventListener('change', e => { draft.forbidExpiredWatch = e.target.checked; });

        document.getElementById('dpAddFirstPrice').addEventListener('click', () => {
          openPriceTierModal('添加首购价格', null, ctx, tier => { draft.firstPrices.push(tier); renderDrawer(); });
        });
        document.getElementById('dpAddRenewPrice').addEventListener('click', () => {
          openPriceTierModal('添加续费价格', null, ctx, tier => { draft.renewPrices.push(tier); renderDrawer(); });
        });
        mask.querySelectorAll('.js-tier-edit').forEach(b => b.addEventListener('click', () => {
          const list = b.dataset.kind === 'renew' ? draft.renewPrices : draft.firstPrices;
          const idx = Number(b.dataset.idx);
          openPriceTierModal(b.dataset.kind === 'renew' ? '编辑续费价格' : '编辑首购价格', list[idx], ctx, tier => {
            list[idx] = tier;
            renderDrawer();
          });
        }));
        mask.querySelectorAll('.js-tier-del').forEach(b => b.addEventListener('click', () => {
          const list = b.dataset.kind === 'renew' ? draft.renewPrices : draft.firstPrices;
          list.splice(Number(b.dataset.idx), 1);
          renderDrawer();
        }));
        document.getElementById('dpToggleDetail').addEventListener('click', () => {
          syncDetailFromDom();
          draft.detailOpen = !draft.detailOpen;
          renderDrawer();
        });
        const showDetChk = document.getElementById('dpShowDetail');
        if (showDetChk) showDetChk.addEventListener('change', () => { draft.showDetailInIntro = showDetChk.checked; });
        mask.querySelectorAll('.js-rich-cmd').forEach(b => b.addEventListener('click', () => {
          const ed = document.getElementById('dpDetailEditor');
          if (ed) ed.focus();
          try { document.execCommand(b.dataset.cmd, false, b.dataset.val || null); } catch (e) {}
          syncDetailFromDom();
        }));
        document.getElementById('dpCancel').addEventListener('click', closeDrawer);
        document.getElementById('dpNext').addEventListener('click', () => {
          if (!validateStep1()) return;
          draft.step = 2;
          renderDrawer();
        });
      } else {
        document.getElementById('dpOwner').addEventListener('change', e => { draft.ownerName = e.target.value; });
        document.getElementById('dpOnline').addEventListener('change', e => { draft.status = e.target.checked ? 'online' : 'offline'; });
        document.getElementById('dpPublic').addEventListener('change', e => { draft.isPublic = e.target.checked; });
        document.getElementById('dpTrial').addEventListener('change', e => { draft.allowTrial = e.target.checked; renderDrawer(); });
        const ts = document.getElementById('dpTrialStage');
        if (ts) ts.addEventListener('change', () => { draft.trialStageId = ts.value; });
        const tc = document.getElementById('dpTrialCount');
        if (tc) tc.addEventListener('input', () => { draft.trialCount = Math.min(1000, Math.max(1, Number(tc.value) || 1)); });

        document.getElementById('dpQrBox').addEventListener('click', () => {
          pickAndUploadSimpleImage(ctx, 'post_pay_qr', 'qr.jpg', ({ url, fileId }) => {
            draft.postPayQrUrl = url;
            draft.postPayQrFileId = fileId;
            renderDrawer();
          });
        });
        document.getElementById('dpPreviewQr').addEventListener('click', () => {
          if (!draft.postPayQrUrl) { showToast('请先上传二维码图片'); return; }
          openModal(
            '付款后展示预览',
            `<div style="text-align:center;padding:12px;"><img src="${escapeHtml(draft.postPayQrUrl)}" style="max-width:220px;border-radius:12px;border:1px solid #eee;" /><div style="margin-top:12px;font-size:13px;color:#5c5249;">${escapeHtml(draft.postPayGuideText || '请扫码联系专属顾问')}</div></div>`,
            '<button type="button" class="btn btn-primary" id="qrPreviewClose">知道了</button>'
          );
          document.getElementById('qrPreviewClose').addEventListener('click', closeModal);
        });
        const guideInp = document.getElementById('dpGuideText');
        const guideCnt = document.getElementById('dpGuideCnt');
        guideInp.addEventListener('input', () => {
          draft.postPayGuideText = guideInp.value.slice(0, 20);
          if (guideCnt) guideCnt.textContent = `${draft.postPayGuideText.length}/20`;
        });
        document.getElementById('dpPosterBox').addEventListener('click', () => {
          pickAndUploadSimpleImage(ctx, 'share_posters', 'poster.jpg', ({ url, fileId }) => {
            draft.sharePosterUrl = url;
            draft.sharePosterFileId = fileId;
            renderDrawer();
          });
        });
        document.getElementById('dpLeadMagnet').addEventListener('change', e => { draft.isLeadMagnet = e.target.checked; });

        document.getElementById('dpPrev').addEventListener('click', () => { draft.step = 1; renderDrawer(); });
        document.getElementById('dpSubmit').addEventListener('click', async () => {
          const btnSub = document.getElementById('dpSubmit');
          btnSub.disabled = true;
          btnSub.textContent = '保存中...';
          try {
            const first = draft.firstPrices[0];
            const calcPrice = first ? (first.chargeType === 'paid' ? Number(first.price || 0) : 0) : 0;
            const res = await API.manageProduct(ctx.getActiveTenantId(), 'save', {
              id: draft.id,
              name: draft.name.trim(),
              category: draft.category || (calcPrice > 0 ? '陪跑全案' : '引流课'),
              price: calcPrice,
              isPublic: draft.isPublic,
              status: draft.status,
              allowTrial: draft.allowTrial,
              isLeadMagnet: draft.isLeadMagnet,
              summary: draft.summary.trim(),
              coverUrl: draft.coverUrl,
              coverFileId: draft.coverFileId,
              catalogPublic: draft.catalogPublic,
              forbidExpiredWatch: draft.forbidExpiredWatch,
              firstPrices: draft.firstPrices,
              renewPrices: draft.renewPrices,
              showDetailInIntro: draft.showDetailInIntro,
              detailContent: draft.detailContent,
              ownerName: draft.ownerName,
              trialStageId: draft.trialStageId,
              trialCount: draft.trialCount,
              postPayQrUrl: draft.postPayQrUrl,
              postPayQrFileId: draft.postPayQrFileId,
              postPayGuideText: draft.postPayGuideText,
              sharePosterUrl: draft.sharePosterUrl,
              sharePosterFileId: draft.sharePosterFileId
            });
            if (res && res.product) replaceProductInState(state, res.product);
            closeDrawer();
            ctx.renderShell();
            showToast(
              API.getMode() === 'demo'
                ? '⚠️ 当前为本地演示模式，产品仅保存在本机浏览器，无法同步到手机！'
                : (isEdit ? '产品已更新' : '产品创建成功')
            );
          } catch (err) {
            btnSub.disabled = false;
            btnSub.textContent = '确定';
            showToast(err.message || '保存失败');
          }
        });
      }
    }

    renderDrawer();
  }

  // ==================== 3. 产品设计器（进入设计） ====================
  function enterProductDesigner(productId, ctx) {
    const { state } = ctx;
    const prod = (state.studioData.products || []).find(p => p.id === productId);
    if (!prod) return;
    state.designProductId = prod.id;
    state.designDraft = {
      id: prod.id,
      name: prod.name,
      unlockMode: prod.unlockMode || 'free',
      stages: JSON.parse(JSON.stringify(prod.stages || []))
    };
    const firstStg = state.designDraft.stages[0] || null;
    const firstNode = firstStg && firstStg.nodes && firstStg.nodes[0] ? firstStg.nodes[0] : null;
    state.designStageId = firstStg ? firstStg.id : '';
    state.designNodeId = firstNode ? firstNode.id : '';
    state.view = 'svc_product_design';
    ctx.renderShell();
  }

  function renderProductDesigner(container, ctx) {
    const { state, API, WF, escapeHtml, showToast, openModal, closeModal } = ctx;
    const draft = state.designDraft;
    if (!draft) {
      state.view = 'svc_products';
      ctx.renderShell();
      return;
    }

    const stages = draft.stages || [];
    const flatNodes = [];
    stages.forEach(st => (st.nodes || []).forEach(nd => flatNodes.push({ stage: st, node: nd })));
    const curPair = flatNodes.find(x => x.node.id === state.designNodeId) || null;
    const curIndex = curPair ? flatNodes.findIndex(x => x.node.id === curPair.node.id) : -1;

    const unlockHintMap = {
      free: '自由模式：学员购买后可任意顺序学习或查看全部章节内容。',
      pass: '闯关模式：学员需完成上一节并打卡后，系统自动解锁下一节。',
      manual: '后台解锁：由导师或助教在「服务管理 / 驾驶舱」中按节奏手动解锁。'
    };

    container.innerHTML = `
      <div class="designer-topbar">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" id="btnDesignerBack">← 返回</button>
          <strong style="font-size:16px;">${escapeHtml(draft.name)}</strong>
          <span class="badge badge-gold">产品结构与内容设计</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" id="btnDesignerPreview">👁️ 用户视角</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnDesignerImport">📥 导入服务流程</button>
          <button type="button" class="btn btn-primary btn-sm" id="btnDesignerSave">💾 保存产品设计</button>
        </div>
      </div>

      <div class="designer-layout">
        <aside class="designer-outline">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:14px;">课程 / 交付目录</strong>
            <span style="font-size:12px;color:#8d6238;">共 ${stages.length} 阶段 · ${flatNodes.length} 个目标</span>
          </div>
          <div style="font-size:12px;color:#7a6f64;margin-top:10px;font-weight:600;">节点解锁模式</div>
          <div class="unlock-pills" id="unlockModePills">
            <button type="button" class="unlock-pill ${draft.unlockMode === 'free' ? 'active' : ''}" data-mode="free">自由</button>
            <button type="button" class="unlock-pill ${draft.unlockMode === 'pass' ? 'active' : ''}" data-mode="pass">闯关</button>
            <button type="button" class="unlock-pill ${draft.unlockMode === 'manual' ? 'active' : ''}" data-mode="manual">后台解锁</button>
          </div>
          <div style="font-size:11.5px;color:#7a6f64;background:#faf7f1;padding:8px 10px;border-radius:8px;margin-bottom:10px;line-height:1.5;">
            ${unlockHintMap[draft.unlockMode] || unlockHintMap.free}
          </div>

          ${stages.length === 0 ? '<div style="text-align:center;color:#9a8f84;font-size:12px;padding:18px 8px;">暂无阶段，请点击下方「＋ 添加阶段」或右上角「导入服务流程」</div>' : stages.map((st, sIdx) => `
            <div class="stage-block">
              <div class="stage-head">
                <input class="stage-title-input js-stage-title" data-sidx="${sIdx}" value="${escapeHtml(st.title)}" />
                <div style="display:flex;gap:2px;">
                  <button type="button" class="mini-icon-btn js-stg-up" data-sidx="${sIdx}" title="上移">↑</button>
                  <button type="button" class="mini-icon-btn js-stg-down" data-sidx="${sIdx}" title="下移">↓</button>
                  <button type="button" class="mini-icon-btn js-stg-del" data-sidx="${sIdx}" title="删除阶段">✕</button>
                </div>
              </div>
              <div>
                ${(st.nodes || []).map((nd, nIdx) => `
                  <div class="node-item ${nd.id === state.designNodeId ? 'active' : ''} js-select-node" data-sid="${escapeHtml(st.id)}" data-nid="${escapeHtml(nd.id)}">
                    <div style="flex:1;min-width:0;">
                      <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(nd.title)}</div>
                      <div style="font-size:11px;color:#9a8f84;">${escapeHtml(nd.type || '图文SOP')} · ${escapeHtml(nd.duration || '30分钟')}${(nd.attachments && nd.attachments.length) ? ` · 📎 ${nd.attachments.length}` : ''}</div>
                    </div>
                    <div style="display:flex;gap:2px;flex-shrink:0;">
                      <button type="button" class="mini-icon-btn js-nd-up" data-sidx="${sIdx}" data-nidx="${nIdx}" title="上移">↑</button>
                      <button type="button" class="mini-icon-btn js-nd-down" data-sidx="${sIdx}" data-nidx="${nIdx}" title="下移">↓</button>
                      <button type="button" class="mini-icon-btn js-nd-del" data-sidx="${sIdx}" data-nidx="${nIdx}" title="删除">✕</button>
                    </div>
                  </div>
                `).join('')}
              </div>
              <button type="button" class="btn btn-outline btn-sm js-add-node" data-sidx="${sIdx}" style="width:100%;margin-top:8px;">＋ 添加目标节点</button>
            </div>
          `).join('')}

          <button type="button" class="btn btn-primary btn-sm" id="btnAddStage" style="width:100%;margin-top:12px;">＋ 添加阶段</button>
        </aside>

        <div class="card">
          ${!curPair ? `
            <div style="text-align:center;padding:80px 20px;color:#9a8f84;">
              <div style="font-size:32px;margin-bottom:10px;">📑</div>
              <div style="font-size:14px;font-weight:600;color:#5c5249;">点击左侧目标节点即可编辑这一节的内容</div>
              <div style="font-size:12px;margin-top:6px;">支持编排课程讲解、SOP 清单、课后作业及交付附件要求。</div>
            </div>
          ` : `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:12px;border-bottom:1px solid #e7dfd2;margin-bottom:16px;">
              <div>
                <div style="font-size:12px;color:#8d6238;font-weight:600;">本节所属阶段：${escapeHtml(curPair.stage.title)}</div>
                <h3 style="font-size:17px;margin-top:2px;">${escapeHtml(curPair.node.title)}</h3>
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-outline btn-sm" id="btnPrevNode" ${curIndex <= 0 ? 'disabled' : ''}>← 上一节</button>
                <button type="button" class="btn btn-outline btn-sm" id="btnNextNode" ${curIndex >= flatNodes.length - 1 ? 'disabled' : ''}>下一节 →</button>
              </div>
            </div>
            <div class="two-col-grid">
              <div class="form-group"><label class="form-label">目标节点标题 *</label><input id="ndTitle" class="form-control" value="${escapeHtml(curPair.node.title)}" /></div>
              <div class="form-group"><label class="form-label">交付 / 内容形式</label>
                <select id="ndType" class="form-control">
                  ${['视频课', '图文SOP', '1V1辅导', '作业打卡', '资料交付'].map(t => `<option value="${t}" ${curPair.node.type === t ? 'selected' : ''}>${t}</option>`).join('')}
                </select>
              </div>
              <div class="form-group"><label class="form-label">建议耗时 / 课时</label><input id="ndDuration" class="form-control" value="${escapeHtml(curPair.node.duration || '')}" placeholder="如：30分钟 / 1课时" /></div>
              <div class="form-group"><label class="form-label">配套资料名称提示（选填）</label><input id="ndAtt" class="form-control" value="${escapeHtml(curPair.node.attachmentHint || '')}" placeholder="如：高客单报价表.xlsx" /></div>
            </div>
            <div class="form-group" style="background:#faf7f1;border:1px solid #e7dfd2;border-radius:10px;padding:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                <div>
                  <strong style="font-size:13px;color:#241e1a;">📎 本节课件 / 模板文档附件 (${(curPair.node.attachments || []).length})</strong>
                  <div style="font-size:11.5px;color:#7a6f64;margin-top:2px;">支持 PDF / Word / PPT / Excel / TXT / 图片（≤50MB）及 MP4 / MP3 / M4A 音视频（≤200MB），云存储直传，学员可在小程序直接打开或播放</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-outline btn-sm" id="btnNdPickLibrary">📂 从资料库挑选</button>
                  <button type="button" class="btn btn-primary btn-sm" id="btnNdUploadAtt">📤 上传课件/音视频</button>
                  <input type="file" id="ndAttFileInp" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg,.webp,.mp4,.mov,.mp3,.m4a,.wav" style="display:none;" />
                </div>
              </div>
              <label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:#5c5249;margin-bottom:8px;cursor:pointer;">
                <input type="checkbox" id="ndAttSyncLib" checked />
                <span>上传同时存入本工作室「公共资料库」方便后续复用</span>
              </label>
              <div style="display:flex;flex-direction:column;gap:6px;">
                ${!(curPair.node.attachments && curPair.node.attachments.length)
                  ? '<div style="font-size:12px;color:#9a8f84;padding:8px 0;">暂未上传课件附件，点击右上方「上传文档」或「从资料库挑选」</div>'
                  : curPair.node.attachments.map((att, aIdx) => `
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:#fff;border:1px solid #efe7db;border-radius:8px;padding:7px 10px;">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                        <span class="badge badge-gold" style="font-size:10.5px;">${escapeHtml(fileExtBadge(att.fileName || att.fileUrl))}</span>
                        <span style="font-size:12.5px;font-weight:600;color:#241e1a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(att.fileName || '未命名文档')}</span>
                        <span style="font-size:11px;color:#8c8278;flex-shrink:0;">${formatFileSize(att.fileSize)}</span>
                      </div>
                      <div style="display:flex;gap:5px;flex-shrink:0;">
                        <button type="button" class="btn btn-outline btn-sm js-nd-att-open" data-aidx="${aIdx}" style="padding:3px 8px;font-size:11px;">查看</button>
                        <button type="button" class="mini-icon-btn js-nd-att-del" data-aidx="${aIdx}" title="移除">✕</button>
                      </div>
                    </div>
                  `).join('')}
              </div>
            </div>
            <div class="form-group"><label class="form-label">本节交付正文与讲义要点</label><textarea id="ndContent" class="form-control" style="min-height:150px;">${escapeHtml(curPair.node.content || '')}</textarea></div>
            <div class="form-group"><label class="form-label">课后作业 / 通关要求（闯关模式下学员需完成）</label><textarea id="ndHw" class="form-control" style="min-height:86px;">${escapeHtml(curPair.node.homeworkPrompt || '')}</textarea></div>
          `}
        </div>
      </div>
    `;

    document.getElementById('btnDesignerBack').addEventListener('click', () => {
      state.view = 'svc_products';
      ctx.renderShell();
    });
    container.querySelectorAll('#unlockModePills .unlock-pill').forEach(b => b.addEventListener('click', () => {
      draft.unlockMode = b.dataset.mode;
      renderProductDesigner(container, ctx);
    }));
    container.querySelectorAll('.js-stage-title').forEach(inp => inp.addEventListener('input', () => {
      draft.stages[Number(inp.dataset.sidx)].title = inp.value;
    }));
    container.querySelectorAll('.js-stg-up').forEach(b => b.addEventListener('click', () => {
      const i = Number(b.dataset.sidx);
      if (i > 0) { const tmp = draft.stages[i - 1]; draft.stages[i - 1] = draft.stages[i]; draft.stages[i] = tmp; renderProductDesigner(container, ctx); }
    }));
    container.querySelectorAll('.js-stg-down').forEach(b => b.addEventListener('click', () => {
      const i = Number(b.dataset.sidx);
      if (i < draft.stages.length - 1) { const tmp = draft.stages[i + 1]; draft.stages[i + 1] = draft.stages[i]; draft.stages[i] = tmp; renderProductDesigner(container, ctx); }
    }));
    container.querySelectorAll('.js-stg-del').forEach(b => b.addEventListener('click', () => {
      draft.stages.splice(Number(b.dataset.sidx), 1);
      renderProductDesigner(container, ctx);
    }));
    document.getElementById('btnAddStage').addEventListener('click', () => {
      const id = 'STG-' + Date.now().toString(36);
      const nid = 'NOD-' + Date.now().toString(36) + '1';
      draft.stages.push({
        id,
        title: `阶段 ${draft.stages.length + 1}：新阶段`,
        nodes: [{ id: nid, title: '新目标节点', type: '图文SOP', duration: '30分钟', content: '', homeworkPrompt: '', attachmentHint: '' }]
      });
      state.designStageId = id;
      state.designNodeId = nid;
      renderProductDesigner(container, ctx);
    });
    container.querySelectorAll('.js-add-node').forEach(b => b.addEventListener('click', () => {
      const st = draft.stages[Number(b.dataset.sidx)];
      const nid = 'NOD-' + Date.now().toString(36) + Math.floor(Math.random() * 99);
      st.nodes.push({ id: nid, title: `目标 ${st.nodes.length + 1}`, type: '图文SOP', duration: '30分钟', content: '', homeworkPrompt: '', attachmentHint: '' });
      state.designStageId = st.id;
      state.designNodeId = nid;
      renderProductDesigner(container, ctx);
    }));
    container.querySelectorAll('.js-select-node').forEach(el => el.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      state.designStageId = el.dataset.sid;
      state.designNodeId = el.dataset.nid;
      renderProductDesigner(container, ctx);
    }));
    container.querySelectorAll('.js-nd-up').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const nodes = draft.stages[Number(b.dataset.sidx)].nodes;
      const ni = Number(b.dataset.nidx);
      if (ni > 0) { const tmp = nodes[ni - 1]; nodes[ni - 1] = nodes[ni]; nodes[ni] = tmp; renderProductDesigner(container, ctx); }
    }));
    container.querySelectorAll('.js-nd-down').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const nodes = draft.stages[Number(b.dataset.sidx)].nodes;
      const ni = Number(b.dataset.nidx);
      if (ni < nodes.length - 1) { const tmp = nodes[ni + 1]; nodes[ni + 1] = nodes[ni]; nodes[ni] = tmp; renderProductDesigner(container, ctx); }
    }));
    container.querySelectorAll('.js-nd-del').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const nodes = draft.stages[Number(b.dataset.sidx)].nodes;
      nodes.splice(Number(b.dataset.nidx), 1);
      renderProductDesigner(container, ctx);
    }));

    if (curPair) {
      const nd = curPair.node;
      document.getElementById('ndTitle').addEventListener('input', e => { nd.title = e.target.value; });
      document.getElementById('ndType').addEventListener('change', e => { nd.type = e.target.value; });
      document.getElementById('ndDuration').addEventListener('input', e => { nd.duration = e.target.value; });
      document.getElementById('ndAtt').addEventListener('input', e => { nd.attachmentHint = e.target.value; });
      document.getElementById('ndContent').addEventListener('input', e => { nd.content = e.target.value; });
      document.getElementById('ndHw').addEventListener('input', e => { nd.homeworkPrompt = e.target.value; });
      const attFileInp = document.getElementById('ndAttFileInp');
      const uploadAttBtn = document.getElementById('btnNdUploadAtt');
      if (uploadAttBtn && attFileInp) {
        uploadAttBtn.addEventListener('click', () => attFileInp.click());
        attFileInp.addEventListener('change', async () => {
          const f = attFileInp.files && attFileInp.files[0];
          if (!f) return;
          const chk = validateUploadFileClient(f);
          if (!chk.ok) {
            showToast(chk.msg);
            return;
          }
          uploadAttBtn.disabled = true;
          uploadAttBtn.textContent = '申请直传中...';
          try {
            const tid = ctx.getActiveTenantId();
            const up = await API.uploadDeliverableFile(tid, 'course_' + draft.id, f, (p) => {
              const pct = typeof p === 'number' ? p : Number((p && (p.pct != null ? p.pct : p.percent)) || 0);
              uploadAttBtn.textContent = pct >= 100 ? '保存链接中...' : `直传中 ${pct}%`;
            });
            if (up && up.storageUsage) state.studioData.storageUsage = up.storageUsage;
            if (!up || !up.ok) throw new Error((up && up.msg) || '上传失败');
            if (!Array.isArray(nd.attachments)) nd.attachments = [];
            const attItem = {
              id: 'ATT-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
              fileName: up.fileName || f.name,
              fileExt: fileExtBadge(up.fileName || f.name),
              fileSize: Number(up.fileSize) || f.size || 0,
              fileId: up.fileId || '',
              fileUrl: up.fileUrl || '',
              uploadTime: new Date().toISOString().slice(0, 16).replace('T', ' ')
            };
            nd.attachments.push(attItem);
            if (!nd.attachmentHint) nd.attachmentHint = attItem.fileName;
            const syncChk = document.getElementById('ndAttSyncLib');
            if (syncChk && syncChk.checked && typeof API.manageLibrary === 'function') {
              try {
                const libRes = await API.manageLibrary(tid, 'save', {
                  title: attItem.fileName.replace(/\.[^.]+$/, ''),
                  category: '课件资料',
                  fileName: attItem.fileName,
                  fileSize: attItem.fileSize,
                  fileId: attItem.fileId,
                  fileUrl: attItem.fileUrl,
                  isPublic: false,
                  summary: `来自课程《${draft.name}》节点「${nd.title}」`
                });
                if (libRes && libRes.doc) replaceLibraryDocInState(state, libRes.doc);
              } catch (e) {}
            }
            showToast('课件附件已上传，点击右上角「保存」同步到小程序');
            renderProductDesigner(container, ctx);
          } catch (err) {
            showToast((err && err.message) || '上传失败');
            uploadAttBtn.disabled = false;
            uploadAttBtn.textContent = '📤 上传文档';
          }
        });
      }
      const pickLibBtn = document.getElementById('btnNdPickLibrary');
      if (pickLibBtn) {
        pickLibBtn.addEventListener('click', () => {
          const allLib = state.studioData.libraryDocs || [];
          const docs = allLib.filter(d => d && d.nodeType !== 'folder');
          openModal(
            '从工作室公共资料库引用课件',
            docs.length === 0
              ? '<div style="text-align:center;color:#7a6f64;padding:24px;">资料库暂无文档，请先在「公共资料库」或当前节点直接上传。</div>'
              : `<div style="max-height:360px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;">
                  ${docs.map(d => {
                    const folderPath = getLibraryFolderPathLabel(allLib, d.folderId);
                    return `
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px;border:1px solid #e7dfd2;border-radius:9px;background:#faf7f1;">
                      <div style="min-width:0;flex:1;">
                        <div style="font-size:13px;font-weight:700;color:#241e1a;">${escapeHtml(d.title)} <span class="badge badge-gold" style="margin-left:4px;font-size:10px;">${escapeHtml(fileExtBadge(d.fileName || d.fileUrl))}</span></div>
                        <div style="font-size:11.5px;color:#7a6f64;margin-top:2px;">${folderPath ? `📁 ${escapeHtml(folderPath)} · ` : ''}${escapeHtml(d.fileName || '')} · ${formatFileSize(d.fileSize)} · ${escapeHtml(d.category || '课件资料')}</div>
                      </div>
                      <button type="button" class="btn btn-primary btn-sm js-pick-lib-doc" data-id="${escapeHtml(d.id)}">引用到本节点</button>
                    </div>`;
                  }).join('')}
                </div>`,
            '<button type="button" class="btn btn-outline" id="mCancel">关闭</button>'
          );
          document.getElementById('mCancel').addEventListener('click', closeModal);
          document.querySelectorAll('.js-pick-lib-doc').forEach(b => b.addEventListener('click', () => {
            const doc = docs.find(x => x.id === b.dataset.id);
            if (!doc) return;
            if (!Array.isArray(nd.attachments)) nd.attachments = [];
            const exists = nd.attachments.some(a => (a.fileId && doc.fileId && a.fileId === doc.fileId) || a.fileName === doc.fileName);
            if (!exists) {
              nd.attachments.push({
                id: 'ATT-' + Date.now().toString(36),
                fileName: doc.fileName || doc.title,
                fileExt: doc.fileExt || fileExtBadge(doc.fileName || doc.fileUrl),
                fileSize: Number(doc.fileSize) || 0,
                fileId: doc.fileId || '',
                fileUrl: doc.fileUrl || '',
                uploadTime: doc.updateTime || doc.createTime || ''
              });
              if (!nd.attachmentHint) nd.attachmentHint = doc.fileName || doc.title;
            }
            closeModal();
            renderProductDesigner(container, ctx);
            showToast('已引用到本节课件附件，请记得点击右上角「保存」');
          }));
        });
      }
      container.querySelectorAll('.js-nd-att-open').forEach(b => b.addEventListener('click', () => {
        const att = (nd.attachments || [])[Number(b.dataset.aidx)];
        if (att) openPcAttachmentFile(att, ctx);
      }));
      container.querySelectorAll('.js-nd-att-del').forEach(b => b.addEventListener('click', () => {
        if (!Array.isArray(nd.attachments)) return;
        nd.attachments.splice(Number(b.dataset.aidx), 1);
        renderProductDesigner(container, ctx);
      }));
      document.getElementById('btnPrevNode').addEventListener('click', () => {
        if (curIndex > 0) {
          state.designStageId = flatNodes[curIndex - 1].stage.id;
          state.designNodeId = flatNodes[curIndex - 1].node.id;
          renderProductDesigner(container, ctx);
        }
      });
      document.getElementById('btnNextNode').addEventListener('click', () => {
        if (curIndex < flatNodes.length - 1) {
          state.designStageId = flatNodes[curIndex + 1].stage.id;
          state.designNodeId = flatNodes[curIndex + 1].node.id;
          renderProductDesigner(container, ctx);
        }
      });
    }

    document.getElementById('btnDesignerImport').addEventListener('click', () => {
      openModal(
        '导入平台标准服务流程',
        `
          <div style="font-size:13px;color:#5c5249;margin-bottom:14px;">选择一套果石标准交付母版追加到当前产品结构中：</div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button type="button" class="btn btn-outline" id="imp5Step" style="justify-content:space-between;"><span>1. 5步商业顾问全案交付线（资质初筛 → 复盘迭代）</span><span class="badge badge-gold">5 阶段</span></button>
            <button type="button" class="btn btn-outline" id="imp12Mod" style="justify-content:space-between;"><span>2. 12大驾驶舱板块陪跑母版 (${WF.getAllCockpitTasks().length} 个节点)</span><span class="badge badge-gold">12 阶段</span></button>
          </div>
        `,
        '<button type="button" class="btn btn-outline" id="mCancel">关闭</button>'
      );
      document.getElementById('mCancel').addEventListener('click', closeModal);
      document.getElementById('imp5Step').addEventListener('click', () => {
        WF.DELIVERY_STEPS.forEach((s, i) => {
          draft.stages.push({
            id: 'STG-IMP-' + Date.now().toString(36) + i,
            title: `${s.code} ${s.title}`,
            nodes: [{ id: 'NOD-IMP-' + Date.now().toString(36) + i, title: `${s.title} · 核心交付物输出`, type: '1V1辅导', duration: '60分钟', content: `围绕「${s.title}」完成诊断与方案输出。`, homeworkPrompt: '提交对应阶段确认清单。', attachmentHint: '' }]
          });
        });
        closeModal();
        renderProductDesigner(container, ctx);
        showToast('已导入 5 步交付流程');
      });
      document.getElementById('imp12Mod').addEventListener('click', () => {
        WF.COCKPIT_MODULES.forEach((m, mi) => {
          draft.stages.push({
            id: 'STG-MOD-' + Date.now().toString(36) + mi,
            title: `${m.moduleNo} ${m.moduleTitle}`,
            nodes: m.tasks.map((t, ti) => ({
              id: 'NOD-MOD-' + Date.now().toString(36) + mi + '_' + ti,
              title: t.title,
              type: t.formType || '图文SOP',
              duration: '45分钟',
              content: t.detail || '',
              homeworkPrompt: t.isMilestone ? '需完成 4 维打星复盘并验收。' : '',
              attachmentHint: ''
            }))
          });
        });
        closeModal();
        renderProductDesigner(container, ctx);
        showToast('已导入 12 大板块交付框架');
      });
    });

    document.getElementById('btnDesignerPreview').addEventListener('click', () => {
      openModal(
        `用户视角预览 · ${draft.name}`,
        `
          <div style="background:#181411;color:#fff6e8;padding:12px 14px;border-radius:10px;margin-bottom:12px;">
            <div style="font-size:15px;font-weight:700;">${escapeHtml(draft.name)}</div>
            <div style="font-size:12px;color:#e2b678;margin-top:3px;">解锁规则：${draft.unlockMode === 'free' ? '自由学习' : (draft.unlockMode === 'pass' ? '闯关解锁' : '导师后台逐节解锁')}</div>
          </div>
          <div style="max-height:380px;overflow-y:auto;">
            ${stages.length === 0 ? '<div style="text-align:center;color:#999;padding:24px;">暂未设计课程/交付节点</div>' : stages.map((st, si) => `
              <div style="border:1px solid #e7dfd2;border-radius:10px;padding:10px 12px;margin-bottom:10px;">
                <div style="font-weight:700;font-size:13px;margin-bottom:6px;">${escapeHtml(st.title)}</div>
                ${(st.nodes || []).map((nd, ni) => {
                  const locked = draft.unlockMode !== 'free' && (si > 0 || ni > 0);
                  return `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-top:1px dashed #eee;font-size:12px;"><span>${locked ? '🔒' : '▶️'} ${escapeHtml(nd.title)}</span><span style="color:#8d6238;">${escapeHtml(nd.type)} · ${escapeHtml(nd.duration)}</span></div>`;
                }).join('')}
              </div>
            `).join('')}
          </div>
        `,
        '<button type="button" class="btn btn-outline" id="mCancel">关闭预览</button>'
      );
      document.getElementById('mCancel').addEventListener('click', closeModal);
    });

    document.getElementById('btnDesignerSave').addEventListener('click', async () => {
      try {
        const res = await API.manageProduct(ctx.getActiveTenantId(), 'saveDesign', {
          id: draft.id,
          unlockMode: draft.unlockMode,
          stages: draft.stages
        });
        if (res && res.product) replaceProductInState(state, res.product);
        showToast('产品设计已保存');
      } catch (err) { showToast(err.message); }
    });
  }

  // ==================== 4. 运营服务：圈子运营 ====================
  function renderCirclesView(container, ctx) {
    const { state, API, escapeHtml, showToast } = ctx;
    const circles = state.studioData.circles || [];
    const tenant = state.studioData.tenant || {};
    const myName = (API.getSession() && API.getSession().user && API.getSession().user.name) || tenant.mentorName || '';

    const mineCount = circles.filter(c => !myName || c.ownerName === myName).length;
    const kw = (state.svcCircleSearch || '').trim().toLowerCase();

    const filtered = circles.filter(c => {
      if (state.svcCircleTab === 'mine' && myName && c.ownerName !== myName && circles.some(x => x.ownerName === myName)) return false;
      if (state.svcCircleStatus === 'active' && c.status !== 'active') return false;
      if (state.svcCircleStatus === 'stopped' && c.status === 'active') return false;
      if (kw && !`${c.name} ${c.productName || ''} ${c.ownerName || ''}`.toLowerCase().includes(kw)) return false;
      return true;
    });

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <h3 style="font-size:16px;">圈子运营</h3>
            <div style="font-size:12px;color:#7a6f64;">私域社区的日常经营 · 圈子与产品互相绑定，成员由购买或邀请进入。</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btnNewCircle">+ 新建圈子</button>
        </div>
        <div class="filter-bar" style="margin-bottom:0;">
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
            <div class="pill-tabs" id="cirOwnerTabs">
              <button type="button" class="pill-tab ${state.svcCircleTab === 'mine' ? 'active' : ''}" data-tab="mine">我的圈子 (${mineCount})</button>
              <button type="button" class="pill-tab ${state.svcCircleTab === 'all' ? 'active' : ''}" data-tab="all">全部圈子 (${circles.length})</button>
            </div>
            <div class="pill-tabs" id="cirStatusTabs">
              <button type="button" class="pill-tab ${state.svcCircleStatus === 'active' ? 'active' : ''}" data-st="active">运营中</button>
              <button type="button" class="pill-tab ${state.svcCircleStatus === 'stopped' ? 'active' : ''}" data-st="stopped">已停止</button>
              <button type="button" class="pill-tab ${state.svcCircleStatus === 'all' ? 'active' : ''}" data-st="all">全部</button>
            </div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <input id="cirSearch" class="form-control" style="width:200px;padding:6px 10px;font-size:13px;" placeholder="搜索圈子名称..." value="${escapeHtml(state.svcCircleSearch)}" />
            <button type="button" class="btn btn-outline btn-sm" id="btnCirClear">清空</button>
          </div>
        </div>
      </div>

      ${filtered.length === 0 ? '<div class="card" style="text-align:center;color:#999;padding:42px;">暂无符合条件的私域圈子，点击「+ 新建圈子」创建一个</div>' : `
        <div class="product-card-grid">
          ${filtered.map(c => `
            <div class="product-card">
              <div>
                <div class="pc-head">
                  <div>
                    <div class="pc-title">${escapeHtml(c.name)}</div>
                    <div style="font-size:12px;color:#8d6238;font-weight:600;margin-top:4px;">${Number(c.postCount || (c.posts || []).length)} 动态 · ${Number(c.memberCount || 0)} 成员</div>
                  </div>
                  <label class="switch-toggle">
                    <input type="checkbox" class="js-cir-toggle" data-id="${escapeHtml(c.id)}" ${c.status === 'active' ? 'checked' : ''} />
                    <span class="switch-track"></span>
                  </label>
                </div>
                <div style="font-size:12px;color:#7a6f64;margin:8px 0 10px;">${escapeHtml(c.description || '私域学员交流打卡圈子')}</div>
                <div class="pc-meta-grid">
                  <div>入圈：<strong>${c.joinMode === 'product' ? '关联产品' : (c.joinMode === 'invite' ? '仅限邀请' : '公开加入')}</strong></div>
                  <div>产品：<strong>${escapeHtml(c.productName || '未绑定')}</strong></div>
                  <div>运营：<strong>${escapeHtml(c.ownerName || '主理人')}</strong></div>
                  <div>发售：<strong>${c.isPublic ? '公开' : '私密'}</strong></div>
                </div>
              </div>
              <div class="pc-actions">
                <span class="badge ${c.status === 'active' ? 'badge-done' : 'badge-red'}">${c.status === 'active' ? '运营中' : '已停止'}</span>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-primary btn-sm js-cir-manage" data-id="${escapeHtml(c.id)}">管理</button>
                  <button type="button" class="btn btn-outline btn-sm js-cir-edit" data-id="${escapeHtml(c.id)}">编辑</button>
                  ${ctx.canManageCurrentStudio() ? `<button type="button" class="btn btn-danger btn-sm js-cir-del" data-id="${escapeHtml(c.id)}">删除</button>` : ''}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `}
    `;

    document.getElementById('btnNewCircle').addEventListener('click', () => openCircleModal(null, ctx));
    container.querySelectorAll('#cirOwnerTabs .pill-tab').forEach(b => b.addEventListener('click', () => { state.svcCircleTab = b.dataset.tab; renderCirclesView(container, ctx); }));
    container.querySelectorAll('#cirStatusTabs .pill-tab').forEach(b => b.addEventListener('click', () => { state.svcCircleStatus = b.dataset.st; renderCirclesView(container, ctx); }));
    document.getElementById('cirSearch').addEventListener('input', e => { state.svcCircleSearch = e.target.value; renderCirclesView(container, ctx); });
    document.getElementById('btnCirClear').addEventListener('click', () => { state.svcCircleSearch = ''; renderCirclesView(container, ctx); });

    container.querySelectorAll('.js-cir-toggle').forEach(inp => inp.addEventListener('change', async () => {
      try {
        const res = await API.manageCircle(ctx.getActiveTenantId(), 'toggleStatus', { id: inp.dataset.id });
        if (res && res.circle) replaceCircleInState(state, res.circle);
        ctx.renderShell();
        showToast(res.circle.status === 'active' ? '圈子已恢复运营' : '圈子已停止');
      } catch (err) { showToast(err.message); }
    }));
    container.querySelectorAll('.js-cir-manage').forEach(b => b.addEventListener('click', () => {
      const hit = circles.find(x => x.id === b.dataset.id);
      if (hit) openCircleManageModal(hit, ctx);
    }));
    container.querySelectorAll('.js-cir-edit').forEach(b => b.addEventListener('click', () => {
      const hit = circles.find(x => x.id === b.dataset.id);
      if (hit) openCircleModal(hit, ctx);
    }));
    container.querySelectorAll('.js-cir-del').forEach(b => b.addEventListener('click', async () => {
      const hit = circles.find(x => x.id === b.dataset.id);
      if (!hit || !confirm(`确认删除圈子「${hit.name}」吗？`)) return;
      try {
        await API.manageCircle(ctx.getActiveTenantId(), 'delete', { id: hit.id });
        state.studioData.circles = circles.filter(x => x.id !== hit.id);
        ctx.renderShell();
        showToast('圈子已删除');
      } catch (err) { showToast(err.message); }
    }));
  }

  function openCircleModal(existing, ctx) {
    const isEdit = !!existing;
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    const products = state.studioData.products || [];
    const defaultOwner = (state.studioData.tenant && state.studioData.tenant.mentorName) || '主理人';
    openModal(
      isEdit ? `编辑圈子 · ${existing.name}` : '新建私域圈子',
      `
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">圈子名称 *</label><input id="cmName" class="form-control" value="${escapeHtml(isEdit ? existing.name : '')}" placeholder="如：高客单实战打卡圈" /></div>
          <div class="form-group"><label class="form-label">绑定关联产品</label>
            <select id="cmProd" class="form-control">
              <option value="">不绑定特定产品</option>
              ${products.map(p => `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name)}" ${(isEdit && existing.productId === p.id) ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label class="form-label">入圈门槛</label>
            <select id="cmJoin" class="form-control">
              <option value="product" ${(!isEdit || existing.joinMode === 'product') ? 'selected' : ''}>关联产品购买自动入圈</option>
              <option value="invite" ${(isEdit && existing.joinMode === 'invite') ? 'selected' : ''}>导师邀请进入</option>
              <option value="public" ${(isEdit && existing.joinMode === 'public') ? 'selected' : ''}>公开发售 / 自由加入</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">运营人</label><input id="cmOwner" class="form-control" value="${escapeHtml(isEdit ? existing.ownerName : defaultOwner)}" /></div>
          <div class="form-group"><label class="form-label">当前成员数</label><input id="cmMembers" class="form-control" type="number" value="${isEdit ? Number(existing.memberCount || 0) : 1}" /></div>
          <div class="form-group"><label class="form-label">可见发售范围</label>
            <select id="cmPublic" class="form-control">
              <option value="true" ${(!isEdit || existing.isPublic) ? 'selected' : ''}>公开</option>
              <option value="false" ${(isEdit && !existing.isPublic) ? 'selected' : ''}>私密</option>
            </select>
          </div>
        </div>
        <div class="form-group"><label class="form-label">圈子公告与简介</label><textarea id="cmDesc" class="form-control">${escapeHtml(isEdit ? existing.description || '' : '')}</textarea></div>
      `,
      `<button type="button" class="btn btn-outline" id="mCancel">取消</button><button type="button" class="btn btn-primary" id="mSaveCir">${isEdit ? '保存修改' : '确认创建'}</button>`
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSaveCir').addEventListener('click', async () => {
      try {
        const sel = document.getElementById('cmProd');
        const opt = sel.options[sel.selectedIndex];
        const res = await API.manageCircle(ctx.getActiveTenantId(), 'save', {
          id: isEdit ? existing.id : '',
          name: document.getElementById('cmName').value,
          productId: sel.value,
          productName: sel.value && opt ? opt.dataset.name : '',
          joinMode: document.getElementById('cmJoin').value,
          ownerName: document.getElementById('cmOwner').value,
          memberCount: Number(document.getElementById('cmMembers').value) || 0,
          isPublic: document.getElementById('cmPublic').value === 'true',
          description: document.getElementById('cmDesc').value
        });
        if (res && res.circle) replaceCircleInState(state, res.circle);
        closeModal();
        ctx.renderShell();
        showToast(isEdit ? '圈子已更新' : '圈子创建成功');
      } catch (err) { showToast(err.message); }
    });
  }

  function openCircleManageModal(circle, ctx) {
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    function renderBody() {
      const posts = circle.posts || [];
      openModal(
        `圈子动态管理 · ${circle.name}（${circle.memberCount || 0} 成员）`,
        `
          <div style="background:#faf7f1;border:1px solid #e7dfd2;border-radius:10px;padding:12px;margin-bottom:14px;">
            <div class="form-group" style="margin-bottom:8px;">
              <label class="form-label">发布官方动态 / 作业点评</label>
              <textarea id="cirPostTxt" class="form-control" style="min-height:70px;" placeholder="分享最新案例战果、答疑通知或作业要求..."></textarea>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="cirPostPin" /> 设为置顶精华</label>
              <button type="button" class="btn btn-primary btn-sm" id="btnAddCirPost">发布动态</button>
            </div>
          </div>
          <div style="max-height:300px;overflow-y:auto;">
            ${posts.length === 0 ? '<div style="text-align:center;color:#999;padding:24px;">暂无圈子动态</div>' : posts.map(p => `
              <div style="padding:10px 12px;border:1px solid #eee6da;border-radius:8px;margin-bottom:8px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                  <div><strong>${escapeHtml(p.author)}</strong> ${p.pinned ? '<span class="badge badge-gold">置顶</span>' : ''} <span style="font-size:11px;color:#9a8f84;margin-left:6px;">${escapeHtml(p.createTime)}</span></div>
                  <button type="button" class="btn btn-outline btn-sm js-del-cpost" data-pid="${escapeHtml(p.id)}">删除</button>
                </div>
                <div style="font-size:13px;line-height:1.6;">${escapeHtml(p.content)}</div>
              </div>
            `).join('')}
          </div>
        `,
        '<button type="button" class="btn btn-outline" id="mCancel">完成</button>'
      );
      document.getElementById('mCancel').addEventListener('click', () => { closeModal(); ctx.renderShell(); });
      document.getElementById('btnAddCirPost').addEventListener('click', async () => {
        try {
          const res = await API.manageCircle(ctx.getActiveTenantId(), 'addPost', {
            id: circle.id,
            content: document.getElementById('cirPostTxt').value,
            pinned: document.getElementById('cirPostPin').checked
          });
          if (res && res.circle) {
            Object.assign(circle, res.circle);
            replaceCircleInState(state, res.circle);
          }
          showToast('动态已发布');
          renderBody();
        } catch (err) { showToast(err.message); }
      });
      document.querySelectorAll('.js-del-cpost').forEach(b => b.addEventListener('click', async () => {
        try {
          const res = await API.manageCircle(ctx.getActiveTenantId(), 'deletePost', { id: circle.id, postId: b.dataset.pid });
          if (res && res.circle) {
            Object.assign(circle, res.circle);
            replaceCircleInState(state, res.circle);
          }
          showToast('动态已删除');
          renderBody();
        } catch (err) { showToast(err.message); }
      }));
    }
    renderBody();
  }

  // ==========================================================================
  // 订单管理（独立订单集合 zy_orders：收款/尾款/退款/关联学员/CSV 对账单）
  // ==========================================================================
  const ORDER_STATUS_META = {
    pending: { label: '待核验', cls: 'badge-pending' },
    partial: { label: '部分收款', cls: 'badge-progress' },
    paid: { label: '已收款', cls: 'badge-done' },
    refunded: { label: '已退款', cls: 'badge-red' },
    cancelled: { label: '已作废', cls: 'badge-pending' }
  };

  const ORDER_SOURCE_LABEL = {
    miniprogram: '小程序下单',
    miniprogram_admin: '小程序导师代录',
    offline: 'PC 线下录入'
  };

  function formatMoney(n) {
    return '¥' + (Number(n) || 0).toLocaleString();
  }

  function matchOrderDateRange(createTime, range) {
    if (!range || range === 'all') return true;
    const s = String(createTime || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s + 'T00:00:00');
    const now = new Date();
    if (range === 'month') {
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }
    const days = range === '7d' ? 7 : 30;
    const diffMs = now.getTime() - d.getTime();
    return diffMs >= -86400000 && diffMs <= days * 86400000;
  }

  function exportOrdersCsv(orders, studioName) {
    const headers = ['订单号', '下单时间', '学员姓名', '手机号', '行业', '购买产品', '成交金额', '已收金额', '待收尾款', '退款金额', '订单状态', '收款渠道', '订单来源', '负责人', '关联档案ID', '备注'];
    const escCsv = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = orders.map(o => {
      const remain = (o.status === 'cancelled' || o.status === 'refunded') ? 0 : Math.max(0, (Number(o.totalAmount) || 0) - (Number(o.paidAmount) || 0));
      const st = (ORDER_STATUS_META[o.status] && ORDER_STATUS_META[o.status].label) || o.status || '';
      return [
        o.orderNo || o.id, o.createTime || '', o.buyerName || '', o.buyerPhone || '', o.buyerIndustry || '',
        o.productName || '', Number(o.totalAmount) || 0, Number(o.paidAmount) || 0, remain,
        Number(o.refundAmount) || 0, st, o.payChannel || '', ORDER_SOURCE_LABEL[o.source] || o.source || '',
        o.ownerName || '', o.projectId || '未关联', o.remark || ''
      ].map(escCsv).join(',');
    });
    const csv = '\uFEFF' + [headers.map(escCsv).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `${(studioName || '工作室').replace(/[\\/:*?"<>|]/g, '_')}_订单对账单_${dStr}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderOrdersView(container, ctx) {
    const { state, escapeHtml, showToast, canManageCurrentStudio } = ctx;
    const allOrders = state.studioData.orders || [];
    const projects = state.studioData.projects || [];
    const products = state.studioData.products || [];
    const projectMap = {};
    const projectByPhone = {};
    projects.forEach(p => {
      if (p && p.id) projectMap[p.id] = p;
      const ph = String((p && p.phone) || '').trim();
      if (ph && !projectByPhone[ph]) projectByPhone[ph] = p;
    });

    const tab = state.svcOrderTab || 'all';
    const prodFilter = state.svcOrderProduct || '';
    const chanFilter = state.svcOrderChannel || '';
    const rangeFilter = state.svcOrderRange || 'all';
    const kw = String(state.svcOrderSearch || '').trim().toLowerCase();

    let totalNetPaid = 0;
    let monthPaid = 0;
    let monthCount = 0;
    let unpaidBalance = 0;
    let unpaidCount = 0;
    let totalRefund = 0;
    const counts = { all: allOrders.length, pending: 0, partial: 0, paid: 0, refunded: 0, cancelled: 0 };

    allOrders.forEach(o => {
      const st = o.status || 'pending';
      if (counts[st] !== undefined) counts[st] += 1;
      const tot = Number(o.totalAmount) || 0;
      const paid = Number(o.paidAmount) || 0;
      const ref = Number(o.refundAmount) || 0;
      if (st !== 'cancelled') {
        totalNetPaid += Math.max(0, paid - ref);
      }
      if (matchOrderDateRange(o.createTime, 'month') && st !== 'cancelled' && st !== 'refunded') {
        monthPaid += paid;
        monthCount += 1;
      }
      if (st === 'pending' || st === 'partial') {
        unpaidBalance += Math.max(0, tot - paid);
        unpaidCount += 1;
      }
      if (st === 'refunded') {
        totalRefund += ref;
      }
    });

    const productNames = Array.from(new Set([
      ...products.map(p => p.name).filter(Boolean),
      ...allOrders.map(o => o.productName).filter(Boolean)
    ]));
    const channels = Array.from(new Set([
      '微信支付', '微信转账', '支付宝', '对公转账', '银行卡/POS',
      ...allOrders.map(o => o.payChannel).filter(Boolean)
    ]));

    const filtered = allOrders.filter(o => {
      if (tab !== 'all' && o.status !== tab) return false;
      if (prodFilter && o.productName !== prodFilter) return false;
      if (chanFilter && o.payChannel !== chanFilter) return false;
      if (!matchOrderDateRange(o.createTime, rangeFilter)) return false;
      if (kw) {
        const hay = `${o.orderNo || ''} ${o.buyerName || ''} ${o.buyerPhone || ''} ${o.productName || ''} ${o.ownerName || ''} ${o.remark || ''}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    const canEdit = canManageCurrentStudio();
    const isOwnerOrPlatform = canEdit;

    container.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:16px;">
        <div class="card" style="padding:16px 18px;">
          <div style="font-size:12px;color:#8A7E72;margin-bottom:6px;">累计实收净额</div>
          <div style="font-size:24px;font-weight:700;color:#2E2A25;">${formatMoney(totalNetPaid)}</div>
          <div style="font-size:12px;color:#A19588;margin-top:4px;">共 ${allOrders.length} 笔订单（已扣退款）</div>
        </div>
        <div class="card" style="padding:16px 18px;">
          <div style="font-size:12px;color:#8A7E72;margin-bottom:6px;">本月成交实收</div>
          <div style="font-size:24px;font-weight:700;color:#8C6B32;">${formatMoney(monthPaid)}</div>
          <div style="font-size:12px;color:#A19588;margin-top:4px;">本月有效成单 ${monthCount} 笔</div>
        </div>
        <div class="card" style="padding:16px 18px;">
          <div style="font-size:12px;color:#8A7E72;margin-bottom:6px;">待核验 / 待收尾款</div>
          <div style="font-size:24px;font-weight:700;color:#C47A1C;">${formatMoney(unpaidBalance)}</div>
          <div style="font-size:12px;color:#A19588;margin-top:4px;">待跟进订单 ${unpaidCount} 笔</div>
        </div>
        <div class="card" style="padding:16px 18px;">
          <div style="font-size:12px;color:#8A7E72;margin-bottom:6px;">累计退款金额</div>
          <div style="font-size:24px;font-weight:700;color:#B84A39;">${formatMoney(totalRefund)}</div>
          <div style="font-size:12px;color:#A19588;margin-top:4px;">已退款 ${counts.refunded} 笔 · 已作废 ${counts.cancelled} 笔</div>
        </div>
      </div>

      <div class="card" style="padding:16px 18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
          <div class="pill-tabs" id="ordStatusTabs">
            <button class="pill-tab ${tab === 'all' ? 'active' : ''}" data-tab="all">全部 (${counts.all})</button>
            <button class="pill-tab ${tab === 'pending' ? 'active' : ''}" data-tab="pending">待核验 (${counts.pending})</button>
            <button class="pill-tab ${tab === 'partial' ? 'active' : ''}" data-tab="partial">部分收款 (${counts.partial})</button>
            <button class="pill-tab ${tab === 'paid' ? 'active' : ''}" data-tab="paid">已收款 (${counts.paid})</button>
            <button class="pill-tab ${tab === 'refunded' ? 'active' : ''}" data-tab="refunded">已退款 (${counts.refunded})</button>
            <button class="pill-tab ${tab === 'cancelled' ? 'active' : ''}" data-tab="cancelled">已作废 (${counts.cancelled})</button>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button class="btn btn-outline btn-sm" id="btnExportOrdersCsv">导出 CSV 对账单</button>
            ${canEdit ? '<button class="btn btn-primary btn-sm" id="btnAddOrderInline">+ 录入线下订单</button>' : ''}
          </div>
        </div>

        <div class="filter-bar" style="margin-bottom:14px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          <select class="form-control" id="ordProdFilter" style="width:200px;">
            <option value="">全部产品</option>
            ${productNames.map(n => `<option value="${escapeHtml(n)}" ${prodFilter === n ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}
          </select>
          <select class="form-control" id="ordChanFilter" style="width:140px;">
            <option value="">全部渠道</option>
            ${channels.map(c => `<option value="${escapeHtml(c)}" ${chanFilter === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
          </select>
          <select class="form-control" id="ordRangeFilter" style="width:130px;">
            <option value="all" ${rangeFilter === 'all' ? 'selected' : ''}>全部时间</option>
            <option value="7d" ${rangeFilter === '7d' ? 'selected' : ''}>近 7 天</option>
            <option value="30d" ${rangeFilter === '30d' ? 'selected' : ''}>近 30 天</option>
            <option value="month" ${rangeFilter === 'month' ? 'selected' : ''}>本月</option>
          </select>
          <input type="text" class="form-control" id="ordSearchInput" placeholder="搜索订单号 / 学员姓名 / 手机号 / 备注..." value="${escapeHtml(state.svcOrderSearch || '')}" style="flex:1;min-width:220px;">
        </div>

        ${filtered.length === 0 ? `
          <div style="text-align:center;padding:48px 16px;color:#8A7E72;">
            <div style="font-size:32px;margin-bottom:8px;">🧾</div>
            <div style="font-size:15px;font-weight:600;color:#2E2A25;margin-bottom:6px;">暂无符合条件的订单</div>
            <div style="font-size:13px;">学员通过小程序下单会自动沉淀到此，也可点击右上角「+ 录入线下订单」补录微信转账/对公打款记录。</div>
          </div>
        ` : `
          <div style="overflow-x:auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>订单号 / 时间</th>
                  <th>学员信息</th>
                  <th>购买产品</th>
                  <th>金额明细</th>
                  <th>状态</th>
                  <th>渠道 / 来源</th>
                  <th>关联学员档案</th>
                  <th style="text-align:right;">操作</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map(o => {
                  const meta = ORDER_STATUS_META[o.status] || { label: o.status || '未知', cls: 'badge-pending' };
                  const tot = Number(o.totalAmount) || 0;
                  const paid = Number(o.paidAmount) || 0;
                  const ref = Number(o.refundAmount) || 0;
                  const remain = (o.status === 'cancelled' || o.status === 'refunded') ? 0 : Math.max(0, tot - paid);
                  const buyerPhoneKey = String(o.buyerPhone || '').trim();
                  const linkedProj = (o.projectId && projectMap[o.projectId]) || (o.projectId && buyerPhoneKey && projectByPhone[buyerPhoneKey]) || null;
                  return `
                    <tr>
                      <td>
                        <div style="font-weight:600;color:#2E2A25;font-family:monospace;font-size:12px;">${escapeHtml(o.orderNo || o.id)}</div>
                        <div style="font-size:12px;color:#8A7E72;margin-top:2px;">${escapeHtml(o.createTime || '')}</div>
                      </td>
                      <td>
                        <div style="font-weight:600;color:#2E2A25;">${escapeHtml(o.buyerName || '-')}</div>
                        <div style="font-size:12px;color:#8A7E72;">${escapeHtml(o.buyerPhone || '-')}${o.buyerIndustry ? ' · ' + escapeHtml(o.buyerIndustry) : ''}</div>
                      </td>
                      <td>
                        <div style="font-weight:500;color:#2E2A25;max-width:210px;">${escapeHtml(o.productName || '-')}</div>
                        ${o.ownerName ? `<div style="font-size:12px;color:#8A7E72;margin-top:2px;">负责：${escapeHtml(o.ownerName)}</div>` : ''}
                      </td>
                      <td>
                        <div style="font-weight:600;color:#2E2A25;">成交 ${formatMoney(tot)}</div>
                        <div style="font-size:12px;color:#2F7D4C;">实收 ${formatMoney(paid)}${remain > 0 ? ` <span style="color:#C47A1C;">· 待收 ${formatMoney(remain)}</span>` : ''}</div>
                        ${ref > 0 ? `<div style="font-size:12px;color:#B84A39;">已退 ${formatMoney(ref)}</div>` : ''}
                      </td>
                      <td><span class="badge ${meta.cls}">${meta.label}</span></td>
                      <td>
                        <div style="font-size:13px;color:#2E2A25;">${escapeHtml(o.payChannel || '-')}</div>
                        <div style="font-size:12px;color:#8A7E72;">${escapeHtml(ORDER_SOURCE_LABEL[o.source] || o.source || '-')}</div>
                      </td>
                      <td>
                        ${linkedProj ? `
                          <button class="btn btn-outline btn-sm ord-jump-proj" data-proj-id="${escapeHtml(linkedProj.id)}" title="进入学员陪跑驾驶舱">🎯 ${escapeHtml(linkedProj.name)}</button>
                        ` : (o.projectId ? `<span class="badge badge-gold">${escapeHtml(o.projectId)}</span>` : (canEdit && o.status !== 'cancelled' ? `
                          <button class="btn btn-outline btn-sm ord-quick-proj" data-ord-id="${escapeHtml(o.id)}">+ 一键开通档案</button>
                        ` : `<span style="font-size:12px;color:#A19588;">未关联</span>`))}
                      </td>
                      <td style="text-align:right;white-space:nowrap;">
                        <button class="btn btn-outline btn-sm ord-detail-btn" data-ord-id="${escapeHtml(o.id)}">详情</button>
                        ${canEdit && (o.status === 'pending' || o.status === 'partial') ? `<button class="btn btn-primary btn-sm ord-pay-btn" data-ord-id="${escapeHtml(o.id)}" style="margin-left:4px;">${o.status === 'pending' ? '确认到账' : '补录尾款'}</button>` : ''}
                        ${canEdit && (o.status === 'paid' || o.status === 'partial') ? `<button class="btn btn-outline btn-sm ord-refund-btn" data-ord-id="${escapeHtml(o.id)}" style="margin-left:4px;">退款</button>` : ''}
                        ${isOwnerOrPlatform ? `<button class="btn btn-danger btn-sm ord-del-btn" data-ord-id="${escapeHtml(o.id)}" style="margin-left:4px;">删除</button>` : ''}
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

    container.querySelectorAll('#ordStatusTabs .pill-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        state.svcOrderTab = btn.dataset.tab;
        renderOrdersView(container, ctx);
      });
    });
    const prodSel = container.querySelector('#ordProdFilter');
    if (prodSel) prodSel.addEventListener('change', () => { state.svcOrderProduct = prodSel.value; renderOrdersView(container, ctx); });
    const chanSel = container.querySelector('#ordChanFilter');
    if (chanSel) chanSel.addEventListener('change', () => { state.svcOrderChannel = chanSel.value; renderOrdersView(container, ctx); });
    const rangeSel = container.querySelector('#ordRangeFilter');
    if (rangeSel) rangeSel.addEventListener('change', () => { state.svcOrderRange = rangeSel.value; renderOrdersView(container, ctx); });
    const searchInp = container.querySelector('#ordSearchInput');
    if (searchInp) searchInp.addEventListener('input', () => { state.svcOrderSearch = searchInp.value; renderOrdersView(container, ctx); });

    const expBtn = container.querySelector('#btnExportOrdersCsv');
    if (expBtn) expBtn.addEventListener('click', () => {
      if (!filtered.length) return showToast('当前列表没有可导出的订单');
      const studioName = (state.studioData.tenant && state.studioData.tenant.studioName) || '工作室';
      exportOrdersCsv(filtered, studioName);
      showToast(`已导出 ${filtered.length} 笔订单对账单`);
    });
    const addBtn = container.querySelector('#btnAddOrderInline');
    if (addBtn) addBtn.addEventListener('click', () => openOrderModal(null, ctx));

    container.querySelectorAll('.ord-jump-proj').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedProjectId = btn.dataset.projId;
        state.view = 'cockpit';
        ctx.renderShell();
      });
    });
    container.querySelectorAll('.ord-quick-proj').forEach(btn => {
      btn.addEventListener('click', async () => {
        const ord = allOrders.find(x => x.id === btn.dataset.ordId);
        if (!ord) return;
        if (!confirm(`确定为「${ord.buyerName}」开通学员交付档案并关联此订单吗？`)) return;
        try {
          const res = await ctx.API.manageOrder(ctx.getActiveTenantId(), 'linkProject', { id: ord.id, createProject: true });
          if (res.order) replaceOrderInState(state, res.order);
          if (res.project) ctx.replaceProjectInState(res.project);
          showToast(res.assignedPassword ? `已开通档案，初始密码：${res.assignedPassword}` : '已开通学员档案并关联订单');
          ctx.renderShell();
        } catch (err) { showToast(err.message || '开通档案失败'); }
      });
    });
    container.querySelectorAll('.ord-detail-btn').forEach(btn => {
      btn.addEventListener('click', () => openOrderDetailModal(btn.dataset.ordId, ctx));
    });
    container.querySelectorAll('.ord-pay-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const ord = allOrders.find(x => x.id === btn.dataset.ordId);
        if (ord) openOrderPayModal(ord, ctx);
      });
    });
    container.querySelectorAll('.ord-refund-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const ord = allOrders.find(x => x.id === btn.dataset.ordId);
        if (ord) openOrderRefundModal(ord, ctx);
      });
    });
    container.querySelectorAll('.ord-del-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const ord = allOrders.find(x => x.id === btn.dataset.ordId);
        if (!ord) return;
        if (!confirm(`确定永久删除订单「${ord.orderNo || ord.id}」（${ord.buyerName} · ${formatMoney(ord.totalAmount)}）吗？此操作不可撤销。`)) return;
        try {
          await ctx.API.manageOrder(ctx.getActiveTenantId(), 'delete', { id: ord.id });
          removeOrderFromState(state, ord.id);
          showToast('订单已删除');
          ctx.renderShell();
        } catch (err) { showToast(err.message || '删除订单失败'); }
      });
    });
  }

  function openOrderModal(existingOrder, ctx) {
    const { state, API, escapeHtml, showToast, openModal, closeModal, getActiveTenantId, replaceProjectInState, renderShell } = ctx;
    const products = state.studioData.products || [];
    const sessUser = (API.getSession() && API.getSession().user) || null;
    const defaultOwner = (state.studioData.tenant && (state.studioData.tenant.mentorName || (state.studioData.tenant.brandConfig && state.studioData.tenant.brandConfig.mentorName))) || (sessUser && sessUser.name) || '主理人';

    const html = `
      <form id="orderCreateForm">
        <div class="two-col-grid">
          <div class="form-group">
            <label class="form-label">学员姓名 *</label>
            <input type="text" class="form-control" id="ordBuyerName" required placeholder="例如：张先生">
          </div>
          <div class="form-group">
            <label class="form-label">学员手机号 *</label>
            <input type="text" class="form-control" id="ordBuyerPhone" required placeholder="11 位手机号">
          </div>
        </div>
        <div class="two-col-grid">
          <div class="form-group">
            <label class="form-label">所属行业</label>
            <input type="text" class="form-control" id="ordBuyerIndustry" placeholder="例如：教培 / 美业 / 企业服务">
          </div>
          <div class="form-group">
            <label class="form-label">成交负责人</label>
            <input type="text" class="form-control" id="ordOwnerName" value="${escapeHtml(defaultOwner)}">
          </div>
        </div>
        <div class="two-col-grid">
          <div class="form-group">
            <label class="form-label">选择已有产品（可选）</label>
            <select class="form-control" id="ordProductSelect">
              <option value="">-- 手动输入自定义产品 --</option>
              ${products.map(p => `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name)}" data-price="${Number(p.price) || 0}">${escapeHtml(p.name)}（¥${(Number(p.price) || 0).toLocaleString()}）</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">购买产品名称 *</label>
            <input type="text" class="form-control" id="ordProductName" required placeholder="输入产品或服务名称">
          </div>
        </div>
        <div class="two-col-grid">
          <div class="form-group">
            <label class="form-label">订单成交总额（元）*</label>
            <input type="number" min="0" step="1" class="form-control" id="ordTotalAmount" required value="0">
          </div>
          <div class="form-group">
            <label class="form-label">收款状态</label>
            <select class="form-control" id="ordInitStatus">
              <option value="paid">已收全款</option>
              <option value="partial">部分收款（定金/分期）</option>
              <option value="pending">待核验到账（暂未收款）</option>
            </select>
          </div>
        </div>
        <div class="two-col-grid">
          <div class="form-group">
            <label class="form-label">本次已收金额（元）</label>
            <input type="number" min="0" step="1" class="form-control" id="ordPaidAmount" value="0">
          </div>
          <div class="form-group">
            <label class="form-label">收款渠道</label>
            <select class="form-control" id="ordPayChannel">
              <option value="微信转账">微信转账</option>
              <option value="对公转账">对公转账</option>
              <option value="支付宝">支付宝</option>
              <option value="微信支付">微信支付</option>
              <option value="银行卡/POS">银行卡/POS</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">订单备注</label>
          <input type="text" class="form-control" id="ordRemark" placeholder="例如：分两期付款 / 含赠送 1 对 1 诊断">
        </div>
        <div class="form-group" style="display:flex;align-items:center;gap:8px;margin-top:4px;">
          <input type="checkbox" id="ordAutoProject" checked>
          <label for="ordAutoProject" style="margin:0;font-size:13px;color:#2E2A25;cursor:pointer;">同步为该学员开通陪跑交付档案（进入服务管理与驾驶舱）</label>
        </div>
        <div class="form-group" id="ordClientPassWrap">
          <label class="form-label">学员登录密码（选填，留空默认取手机号后 6 位）</label>
          <input type="text" class="form-control" id="ordClientPassword" placeholder="输入 4~20 位登录密码，留空则默认手机号后 6 位" maxlength="20">
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;">
          <button type="button" class="btn btn-outline" id="ordCancelBtn">取消</button>
          <button type="submit" class="btn btn-primary" id="ordSubmitBtn">确认录入订单</button>
        </div>
      </form>
    `;
    openModal('录入线下订单', html);

    const prodSel = document.getElementById('ordProductSelect');
    const prodNameInp = document.getElementById('ordProductName');
    const totalInp = document.getElementById('ordTotalAmount');
    const paidInp = document.getElementById('ordPaidAmount');
    const statusSel = document.getElementById('ordInitStatus');

    const syncPaidByStatus = () => {
      if (statusSel.value === 'paid') {
        paidInp.value = totalInp.value || 0;
        paidInp.readOnly = true;
      } else if (statusSel.value === 'pending') {
        paidInp.value = 0;
        paidInp.readOnly = true;
      } else {
        paidInp.readOnly = false;
      }
    };
    syncPaidByStatus();

    prodSel.addEventListener('change', () => {
      const opt = prodSel.options[prodSel.selectedIndex];
      if (opt && opt.value) {
        prodNameInp.value = opt.dataset.name || '';
        totalInp.value = opt.dataset.price || 0;
        syncPaidByStatus();
      }
    });
    totalInp.addEventListener('input', syncPaidByStatus);
    statusSel.addEventListener('change', syncPaidByStatus);
    const autoProjCb = document.getElementById('ordAutoProject');
    const passWrap = document.getElementById('ordClientPassWrap');
    const syncPassWrap = () => {
      if (passWrap) passWrap.style.display = autoProjCb.checked ? '' : 'none';
    };
    syncPassWrap();
    autoProjCb.addEventListener('change', syncPassWrap);
    document.getElementById('ordCancelBtn').addEventListener('click', closeModal);

    document.getElementById('orderCreateForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const autoCreate = autoProjCb.checked;
      const clientPassword = (document.getElementById('ordClientPassword').value || '').trim();
      if (autoCreate && clientPassword && clientPassword.length < 4) {
        showToast('学员登录密码至少 4 位，或留空自动使用手机号后 6 位');
        return;
      }
      const btn = document.getElementById('ordSubmitBtn');
      btn.disabled = true;
      btn.textContent = '提交中...';
      try {
        const res = await API.manageOrder(getActiveTenantId(), 'create', {
          buyerName: document.getElementById('ordBuyerName').value.trim(),
          buyerPhone: document.getElementById('ordBuyerPhone').value.trim(),
          buyerIndustry: document.getElementById('ordBuyerIndustry').value.trim(),
          ownerName: document.getElementById('ordOwnerName').value.trim(),
          productId: prodSel.value,
          productName: prodNameInp.value.trim(),
          totalAmount: Number(totalInp.value) || 0,
          paidAmount: Number(paidInp.value) || 0,
          status: statusSel.value,
          payChannel: document.getElementById('ordPayChannel').value,
          remark: document.getElementById('ordRemark').value.trim(),
          autoCreateProject: autoCreate,
          clientPassword: autoCreate ? clientPassword : ''
        });
        if (res.order) replaceOrderInState(state, res.order);
        if (res.project) replaceProjectInState(res.project);
        closeModal();
        showToast(res.assignedPassword ? `订单已录入并开通档案，学员初始密码：${res.assignedPassword}` : '线下订单已录入');
        renderShell();
      } catch (err) {
        showToast(err.message || '录入订单失败');
        btn.disabled = false;
        btn.textContent = '确认录入订单';
      }
    });
  }

  function openOrderPayModal(order, ctx) {
    const { state, API, escapeHtml, showToast, openModal, closeModal, getActiveTenantId, replaceProjectInState, renderShell } = ctx;
    const total = Number(order.totalAmount) || 0;
    const paid = Number(order.paidAmount) || 0;
    const remain = Math.max(0, total - paid);
    const html = `
      <form id="ordPayForm">
        <div style="background:#FAF7F2;border-radius:10px;padding:12px 14px;margin-bottom:14px;font-size:13px;color:#5A5047;">
          <div>订单号：<strong>${escapeHtml(order.orderNo || order.id)}</strong> · 学员：<strong>${escapeHtml(order.buyerName)}</strong></div>
          <div style="margin-top:4px;">成交总额：${formatMoney(total)} · 已收：${formatMoney(paid)} · <span style="color:#C47A1C;font-weight:600;">当前待收：${formatMoney(remain)}</span></div>
        </div>
        <div class="two-col-grid">
          <div class="form-group">
            <label class="form-label">本次实收金额（元）*</label>
            <input type="number" min="0" step="1" class="form-control" id="payAddAmount" required value="${remain}">
          </div>
          <div class="form-group">
            <label class="form-label">收款渠道</label>
            <select class="form-control" id="payAddChannel">
              ${['微信转账', '对公转账', '支付宝', '微信支付', '银行卡/POS'].map(c => `<option value="${c}" ${order.payChannel === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">收款备注</label>
          <input type="text" class="form-control" id="payAddNote" value="${paid > 0 ? '补录尾款' : '确认到账'}">
        </div>
        ${!order.projectId ? `
          <div class="form-group" style="display:flex;align-items:center;gap:8px;">
            <input type="checkbox" id="payAutoProj" checked>
            <label for="payAutoProj" style="margin:0;font-size:13px;color:#2E2A25;cursor:pointer;">收款后同步开通学员交付档案</label>
          </div>
          <div class="form-group" id="payClientPassWrap">
            <label class="form-label">学员登录密码（选填，留空默认取手机号后 6 位）</label>
            <input type="text" class="form-control" id="payClientPassword" placeholder="输入 4~20 位登录密码，留空则默认手机号后 6 位" maxlength="20">
          </div>
        ` : ''}
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">
          <button type="button" class="btn btn-outline" id="payCancelBtn">取消</button>
          <button type="submit" class="btn btn-primary" id="paySubmitBtn">确认收款</button>
        </div>
      </form>
    `;
    openModal(paid > 0 ? '补录尾款' : '确认到账', html);
    const payAutoProjEl = document.getElementById('payAutoProj');
    const payPassWrap = document.getElementById('payClientPassWrap');
    if (payAutoProjEl && payPassWrap) {
      payAutoProjEl.addEventListener('change', () => {
        payPassWrap.style.display = payAutoProjEl.checked ? '' : 'none';
      });
    }
    document.getElementById('payCancelBtn').addEventListener('click', closeModal);
    document.getElementById('ordPayForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const autoCreate = !!(payAutoProjEl && payAutoProjEl.checked);
      const payPassEl = document.getElementById('payClientPassword');
      const clientPassword = payPassEl ? payPassEl.value.trim() : '';
      if (autoCreate && clientPassword && clientPassword.length < 4) {
        showToast('学员登录密码至少 4 位，或留空自动使用手机号后 6 位');
        return;
      }
      const btn = document.getElementById('paySubmitBtn');
      btn.disabled = true;
      btn.textContent = '提交中...';
      try {
        const res = await API.manageOrder(getActiveTenantId(), 'confirmPay', {
          id: order.id,
          amount: Number(document.getElementById('payAddAmount').value) || 0,
          payChannel: document.getElementById('payAddChannel').value,
          note: document.getElementById('payAddNote').value.trim(),
          autoCreateProject: autoCreate,
          clientPassword: autoCreate ? clientPassword : ''
        });
        if (res.order) replaceOrderInState(state, res.order);
        if (res.project) replaceProjectInState(res.project);
        closeModal();
        showToast(res.assignedPassword ? `已确认收款并开通档案，密码：${res.assignedPassword}` : '收款记录已更新');
        renderShell();
      } catch (err) {
        showToast(err.message || '确认收款失败');
        btn.disabled = false;
        btn.textContent = '确认收款';
      }
    });
  }

  function openOrderRefundModal(order, ctx) {
    const { state, API, escapeHtml, showToast, openModal, closeModal, getActiveTenantId, renderShell } = ctx;
    const paid = Number(order.paidAmount) || 0;
    const html = `
      <form id="ordRefundForm">
        <div style="background:#FDF3F2;border-radius:10px;padding:12px 14px;margin-bottom:14px;font-size:13px;color:#7A2E25;">
          订单 <strong>${escapeHtml(order.orderNo || order.id)}</strong>（${escapeHtml(order.buyerName)}）累计已收 <strong>${formatMoney(paid)}</strong>，标记退款后订单状态将变为「已退款」并计入退款统计。
        </div>
        <div class="form-group">
          <label class="form-label">退款金额（元）*</label>
          <input type="number" min="1" step="1" class="form-control" id="refAmount" required value="${paid}">
        </div>
        <div class="form-group">
          <label class="form-label">退款原因 *</label>
          <input type="text" class="form-control" id="refReason" required placeholder="例如：学员时间冲突协商退费">
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">
          <button type="button" class="btn btn-outline" id="refCancelBtn">取消</button>
          <button type="submit" class="btn btn-danger" id="refSubmitBtn">确认标记退款</button>
        </div>
      </form>
    `;
    openModal('订单退款登记', html);
    document.getElementById('refCancelBtn').addEventListener('click', closeModal);
    document.getElementById('ordRefundForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('refSubmitBtn');
      btn.disabled = true;
      btn.textContent = '处理中...';
      try {
        const res = await API.manageOrder(getActiveTenantId(), 'refund', {
          id: order.id,
          refundAmount: Number(document.getElementById('refAmount').value) || 0,
          refundReason: document.getElementById('refReason').value.trim()
        });
        if (res.order) replaceOrderInState(state, res.order);
        closeModal();
        showToast('已登记退款');
        renderShell();
      } catch (err) {
        showToast(err.message || '退款登记失败');
        btn.disabled = false;
        btn.textContent = '确认标记退款';
      }
    });
  }

  function openOrderDetailModal(orderId, ctx) {
    const { state, API, escapeHtml, showToast, openModal, closeModal, getActiveTenantId, canManageCurrentStudio, replaceProjectInState, renderShell } = ctx;
    const order = (state.studioData.orders || []).find(x => x.id === orderId);
    if (!order) return;
    const projects = state.studioData.projects || [];
    const meta = ORDER_STATUS_META[order.status] || { label: order.status || '', cls: 'badge-pending' };
    const canEdit = canManageCurrentStudio();
    const logs = Array.isArray(order.payLogs) ? order.payLogs : [];

    const html = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <div>
          <div style="font-family:monospace;font-weight:700;font-size:15px;color:#2E2A25;">${escapeHtml(order.orderNo || order.id)}</div>
          <div style="font-size:12px;color:#8A7E72;margin-top:2px;">下单时间：${escapeHtml(order.createTime || '-')} · 来源：${escapeHtml(ORDER_SOURCE_LABEL[order.source] || order.source || '-')}</div>
        </div>
        <span class="badge ${meta.cls}">${meta.label}</span>
      </div>
      <div style="background:#FAF7F2;border-radius:10px;padding:12px 14px;margin-bottom:14px;font-size:13px;line-height:1.8;">
        <div><strong>学员：</strong>${escapeHtml(order.buyerName)}（${escapeHtml(order.buyerPhone)}）${order.buyerIndustry ? ' · ' + escapeHtml(order.buyerIndustry) : ''}</div>
        <div><strong>产品：</strong>${escapeHtml(order.productName)}</div>
        <div><strong>金额：</strong>成交 ${formatMoney(order.totalAmount)} · 已收 ${formatMoney(order.paidAmount)}${Number(order.refundAmount) > 0 ? ` · 已退 ${formatMoney(order.refundAmount)}` : ''} · 渠道：${escapeHtml(order.payChannel || '-')}</div>
        ${order.refundReason ? `<div style="color:#B84A39;"><strong>退款原因：</strong>${escapeHtml(order.refundReason)}（${escapeHtml(order.refundTime || '')}）</div>` : ''}
        ${order.cancelReason ? `<div style="color:#8A7E72;"><strong>作废原因：</strong>${escapeHtml(order.cancelReason)}（${escapeHtml(order.cancelTime || '')}）</div>` : ''}
      </div>

      <div style="margin-bottom:14px;">
        <div style="font-size:13px;font-weight:600;color:#2E2A25;margin-bottom:8px;">收款 / 退款流水（${logs.length} 条）</div>
        ${logs.length === 0 ? `<div style="font-size:12px;color:#A19588;">暂无收款流水记录</div>` : `
          <div style="border:1px solid #EFE8DC;border-radius:8px;overflow:hidden;">
            ${logs.map(l => `
              <div style="display:flex;justify-content:space-between;padding:8px 12px;border-bottom:1px solid #F5EFE6;font-size:12px;">
                <div><strong>${Number(l.amount) >= 0 ? '+' + formatMoney(l.amount) : '-' + formatMoney(Math.abs(Number(l.amount)))}</strong> · ${escapeHtml(l.channel || '')} · ${escapeHtml(l.note || '')}</div>
                <div style="color:#8A7E72;">${escapeHtml(l.operator || '')} · ${escapeHtml(l.time || '')}</div>
              </div>
            `).join('')}
          </div>
        `}
      </div>

      ${canEdit ? `
        <div class="two-col-grid" style="margin-bottom:12px;">
          <div class="form-group">
            <label class="form-label">关联学员交付档案</label>
            <select class="form-control" id="detLinkProj">
              <option value="">-- 暂不关联 --</option>
              ${projects.map(p => `<option value="${escapeHtml(p.id)}" ${order.projectId === p.id ? 'selected' : ''}>${escapeHtml(p.name)}（${escapeHtml(p.phone)}）</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">负责人</label>
            <input type="text" class="form-control" id="detOwner" value="${escapeHtml(order.ownerName || '')}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">订单备注</label>
          <input type="text" class="form-control" id="detRemark" value="${escapeHtml(order.remark || '')}">
        </div>
      ` : ''}

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;gap:8px;flex-wrap:wrap;">
        <div style="display:flex;gap:8px;">
          ${canEdit && order.status !== 'cancelled' && order.status !== 'refunded' ? `<button class="btn btn-outline btn-sm" id="detCancelOrderBtn">作废订单</button>` : ''}
          ${canEdit && !order.projectId && order.status !== 'cancelled' ? `<button class="btn btn-outline btn-sm" id="detCreateProjBtn">一键开通学员档案</button>` : ''}
          ${order.projectId ? `<button class="btn btn-outline btn-sm" id="detJumpProjBtn">进入学员驾驶舱</button>` : ''}
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-outline" id="detCloseBtn">关闭</button>
          ${canEdit ? `<button class="btn btn-primary" id="detSaveBtn">保存修改</button>` : ''}
        </div>
      </div>
    `;
    openModal('订单详情', html);
    document.getElementById('detCloseBtn').addEventListener('click', closeModal);

    const jumpBtn = document.getElementById('detJumpProjBtn');
    if (jumpBtn) jumpBtn.addEventListener('click', () => {
      closeModal();
      state.selectedProjectId = order.projectId;
      state.view = 'cockpit';
      renderShell();
    });
    const createProjBtn = document.getElementById('detCreateProjBtn');
    if (createProjBtn) createProjBtn.addEventListener('click', async () => {
      try {
        const res = await API.manageOrder(getActiveTenantId(), 'linkProject', { id: order.id, createProject: true });
        if (res.order) replaceOrderInState(state, res.order);
        if (res.project) replaceProjectInState(res.project);
        closeModal();
        showToast(res.assignedPassword ? `已开通档案，初始密码：${res.assignedPassword}` : '已开通学员档案');
        renderShell();
      } catch (err) { showToast(err.message || '开通失败'); }
    });
    const cancelOrdBtn = document.getElementById('detCancelOrderBtn');
    if (cancelOrdBtn) cancelOrdBtn.addEventListener('click', async () => {
      const reason = prompt('请输入作废原因（可选）：', '录单有误/客户取消');
      if (reason === null) return;
      try {
        const res = await API.manageOrder(getActiveTenantId(), 'cancel', { id: order.id, cancelReason: reason });
        if (res.order) replaceOrderInState(state, res.order);
        closeModal();
        showToast('订单已作废');
        renderShell();
      } catch (err) { showToast(err.message || '作废失败'); }
    });
    const saveBtn = document.getElementById('detSaveBtn');
    if (saveBtn) saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      try {
        const nextProjId = document.getElementById('detLinkProj').value;
        if (nextProjId !== (order.projectId || '')) {
          const r1 = await API.manageOrder(getActiveTenantId(), 'linkProject', { id: order.id, projectId: nextProjId });
          if (r1.order) replaceOrderInState(state, r1.order);
        }
        const r2 = await API.manageOrder(getActiveTenantId(), 'updateNote', {
          id: order.id,
          ownerName: document.getElementById('detOwner').value.trim(),
          remark: document.getElementById('detRemark').value.trim()
        });
        if (r2.order) replaceOrderInState(state, r2.order);
        closeModal();
        showToast('订单信息已更新');
        renderShell();
      } catch (err) {
        showToast(err.message || '保存失败');
        saveBtn.disabled = false;
      }
    });
  }

  // ==========================================================================
  // 阶段复盘战报（一键生成朋友圈长图 PNG + 复制朋友圈配文 + 一键沉淀案例库）
  // ==========================================================================
  const REPORT_THEMES = {
    gold: {
      name: '暖金尊享',
      bgTop: '#1E1813', bgMid: '#2A2118', bgBot: '#18130E',
      cardBg: 'rgba(255,250,242,0.07)', cardBorder: 'rgba(226,182,120,0.28)',
      innerBg: 'rgba(255,248,236,0.05)',
      accent: '#E2B678', accentStrong: '#F3D299', accentBg: 'rgba(226,182,120,0.16)',
      title: '#FFF8EE', text: '#EFE4D4', muted: '#B5A591', line: 'rgba(226,182,120,0.18)',
      footerBg: '#130F0B'
    },
    ivory: {
      name: '象牙雅白',
      bgTop: '#FAF6F0', bgMid: '#F5EFE5', bgBot: '#EFE6D8',
      cardBg: '#FFFFFF', cardBorder: '#E7DAC6',
      innerBg: '#FAF6F0',
      accent: '#9A6F38', accentStrong: '#7E5623', accentBg: '#F4E8D5',
      title: '#241E18', text: '#42382E', muted: '#857768', line: '#ECE2D3',
      footerBg: '#241E18'
    },
    obsidian: {
      name: '黑曜典藏',
      bgTop: '#0F1115', bgMid: '#171A21', bgBot: '#0D0F13',
      cardBg: 'rgba(255,255,255,0.06)', cardBorder: 'rgba(212,175,55,0.26)',
      innerBg: 'rgba(255,255,255,0.04)',
      accent: '#D8B36A', accentStrong: '#F0D594', accentBg: 'rgba(216,179,106,0.15)',
      title: '#F7F8FA', text: '#D9DDE5', muted: '#8F96A3', line: 'rgba(255,255,255,0.1)',
      footerBg: '#090A0D'
    }
  };

  function maskStudentName(name) {
    const s = String(name || '').trim();
    if (!s) return '某学员';
    return s.slice(0, 1) + '总';
  }

  function drawRoundedRectPath(ctx2d, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx2d.beginPath();
    ctx2d.moveTo(x + rr, y);
    ctx2d.arcTo(x + w, y, x + w, y + h, rr);
    ctx2d.arcTo(x + w, y + h, x, y + h, rr);
    ctx2d.arcTo(x, y + h, x, y, rr);
    ctx2d.arcTo(x, y, x + w, y, rr);
    ctx2d.closePath();
  }

  function wrapCanvasLines(ctx2d, text, maxWidth, maxLines) {
    const raw = String(text || '').replace(/\r/g, '');
    const paras = raw.split('\n');
    const lines = [];
    for (let p = 0; p < paras.length; p++) {
      const chars = Array.from(paras[p]);
      let line = '';
      for (let i = 0; i < chars.length; i++) {
        const test = line + chars[i];
        if (ctx2d.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = chars[i];
          if (maxLines && lines.length >= maxLines) {
            lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1) + '…';
            return lines;
          }
        } else {
          line = test;
        }
      }
      if (line || paras[p] === '') lines.push(line);
      if (maxLines && lines.length >= maxLines) return lines.slice(0, maxLines);
    }
    return lines.length ? lines : [''];
  }

  function drawStageReportCanvas(canvas, cfg) {
    const W = 750;
    const PAD = 44;
    const CARD_W = W - PAD * 2;
    const theme = REPORT_THEMES[cfg.theme] || REPORT_THEMES.gold;
    const fontSans = '"PingFang SC", "Microsoft YaHei", "Helvetica Neue", sans-serif';
    const dpr = 2;

    const tmpCtx = canvas.getContext('2d');
    tmpCtx.font = `400 24px ${fontSans}`;
    const summaryLines = wrapCanvasLines(tmpCtx, cfg.summary || '在导师 1 对 1 深度陪跑下，已完成核心定位梳理与商业闭环落地。', CARD_W - 64, 6);
    const milestones = (cfg.milestones || []).slice(0, 3);

    const headerH = 310;
    const kpiH = 164;
    const metricsH = 294;
    const milestoneH = milestones.length ? (96 + milestones.length * 74 + 14) : 0;
    const summaryH = 112 + summaryLines.length * 38;
    const footerH = cfg.showFooter ? 196 : 64;
    const gap = 26;
    const totalH = 44 + headerH + gap + kpiH + gap + metricsH + (milestoneH ? gap + milestoneH : 0) + gap + summaryH + 36 + footerH;

    canvas.width = W * dpr;
    canvas.height = totalH * dpr;
    const c = canvas.getContext('2d');
    c.scale(dpr, dpr);

    const bgGrad = c.createLinearGradient(0, 0, 0, totalH);
    bgGrad.addColorStop(0, theme.bgTop);
    bgGrad.addColorStop(0.5, theme.bgMid);
    bgGrad.addColorStop(1, theme.bgBot);
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, W, totalH);

    const glow = c.createRadialGradient(W * 0.5, 90, 20, W * 0.5, 90, 380);
    glow.addColorStop(0, cfg.theme === 'ivory' ? 'rgba(212,167,106,0.22)' : 'rgba(226,182,120,0.20)');
    glow.addColorStop(1, 'rgba(226,182,120,0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, W, 420);

    let y = 44;

    drawRoundedRectPath(c, PAD, y, CARD_W, headerH, 24);
    c.fillStyle = theme.cardBg;
    c.fill();
    c.strokeStyle = theme.cardBorder;
    c.lineWidth = 1.5;
    c.stroke();

    c.fillStyle = theme.accent;
    c.font = `600 22px ${fontSans}`;
    c.fillText(`✦ ${cfg.studioName || '果石空间工作室'}`, PAD + 32, y + 48);

    c.textAlign = 'right';
    c.fillStyle = theme.muted;
    c.font = `500 20px ${fontSans}`;
    c.fillText(cfg.dateText || '', PAD + CARD_W - 32, y + 48);
    c.textAlign = 'left';

    c.fillStyle = theme.title;
    c.font = `700 42px ${fontSans}`;
    c.fillText(cfg.reportTitle || '阶段陪跑复盘战报', PAD + 32, y + 114);

    c.fillStyle = theme.accent;
    c.fillRect(PAD + 32, y + 134, 72, 4);

    drawRoundedRectPath(c, PAD + 28, y + 158, CARD_W - 56, 124, 16);
    c.fillStyle = theme.innerBg;
    c.fill();

    c.fillStyle = theme.title;
    c.font = `700 30px ${fontSans}`;
    c.fillText(cfg.displayName || '学员', PAD + 52, y + 206);

    const badgeTxt = cfg.stepName || '深度陪跑中';
    c.font = `600 20px ${fontSans}`;
    const bw = Math.min(260, c.measureText(badgeTxt).width + 32);
    drawRoundedRectPath(c, PAD + CARD_W - 52 - bw, y + 178, bw, 38, 19);
    c.fillStyle = theme.accentBg;
    c.fill();
    c.fillStyle = theme.accentStrong;
    c.textAlign = 'center';
    c.fillText(badgeTxt, PAD + CARD_W - 52 - bw / 2, y + 204);
    c.textAlign = 'left';

    c.fillStyle = theme.muted;
    c.font = `400 22px ${fontSans}`;
    const metaLine = `${cfg.industry || '商业增长'}  ｜  ${cfg.productName || '年度陪跑全案'}`;
    const metaTrunc = wrapCanvasLines(c, metaLine, CARD_W - 104, 1)[0];
    c.fillText(metaTrunc, PAD + 52, y + 252);

    y += headerH + gap;

    drawRoundedRectPath(c, PAD, y, CARD_W, kpiH, 22);
    c.fillStyle = theme.cardBg;
    c.fill();
    c.strokeStyle = theme.cardBorder;
    c.lineWidth = 1.5;
    c.stroke();

    const kpis = [
      { label: '驾驶舱推进度', val: `${cfg.taskPercent || 0}%`, sub: `${cfg.taskDone || 0}/${cfg.taskTotal || 42} 节点` },
      { label: '运营线里程碑', val: `${cfg.pipeDone || 0}/${cfg.pipeTotal || 10}`, sub: '标准闭环落地' },
      { label: '1 对 1 深度辅导', val: `${cfg.sessionCount || 0} 次`, sub: `交付文档 ${cfg.deliverableCount || 0} 份` }
    ];
    const colW = CARD_W / 3;
    kpis.forEach((k, idx) => {
      const cx = PAD + colW * idx + colW / 2;
      if (idx > 0) {
        c.strokeStyle = theme.line;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(PAD + colW * idx, y + 32);
        c.lineTo(PAD + colW * idx, y + kpiH - 32);
        c.stroke();
      }
      c.textAlign = 'center';
      c.fillStyle = theme.muted;
      c.font = `500 20px ${fontSans}`;
      c.fillText(k.label, cx, y + 48);
      c.fillStyle = theme.accentStrong;
      c.font = `700 40px ${fontSans}`;
      c.fillText(k.val, cx, y + 102);
      c.fillStyle = theme.muted;
      c.font = `400 18px ${fontSans}`;
      c.fillText(k.sub, cx, y + 136);
    });
    c.textAlign = 'left';
    y += kpiH + gap;

    drawRoundedRectPath(c, PAD, y, CARD_W, metricsH, 22);
    c.fillStyle = theme.cardBg;
    c.fill();
    c.strokeStyle = theme.cardBorder;
    c.lineWidth = 1.5;
    c.stroke();

    c.fillStyle = theme.accent;
    c.font = `700 24px ${fontSans}`;
    c.fillText('📈 核心经营指标突破', PAD + 30, y + 46);

    const cellW = (CARD_W - 60 - 18) / 2;
    const cellH = 98;
    const metricCards = cfg.metricCards || [];
    metricCards.slice(0, 4).forEach((m, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const mx = PAD + 30 + col * (cellW + 18);
      const my = y + 68 + row * (cellH + 16);
      drawRoundedRectPath(c, mx, my, cellW, cellH, 14);
      c.fillStyle = theme.innerBg;
      c.fill();
      c.fillStyle = theme.muted;
      c.font = `500 19px ${fontSans}`;
      c.fillText(m.label, mx + 18, my + 30);
      c.fillStyle = theme.muted;
      c.font = `400 18px ${fontSans}`;
      const bef = wrapCanvasLines(c, `入营前：${m.before || '待梳理'}`, cellW - 36, 1)[0];
      c.fillText(bef, mx + 18, my + 56);
      c.fillStyle = theme.accentStrong;
      c.font = `700 22px ${fontSans}`;
      const aft = wrapCanvasLines(c, `现在：${m.after || '持续提升中'}`, cellW - 36, 1)[0];
      c.fillText(aft, mx + 18, my + 84);
    });
    y += metricsH + gap;

    if (milestoneH > 0) {
      drawRoundedRectPath(c, PAD, y, CARD_W, milestoneH, 22);
      c.fillStyle = theme.cardBg;
      c.fill();
      c.strokeStyle = theme.cardBorder;
      c.lineWidth = 1.5;
      c.stroke();

      c.fillStyle = theme.accent;
      c.font = `700 24px ${fontSans}`;
      c.fillText('🏅 近期阶段交付与实战记录', PAD + 30, y + 46);

      milestones.forEach((ms, idx) => {
        const ry = y + 78 + idx * 74;
        drawRoundedRectPath(c, PAD + 30, ry, CARD_W - 60, 60, 12);
        c.fillStyle = theme.innerBg;
        c.fill();
        c.fillStyle = theme.accent;
        c.beginPath();
        c.arc(PAD + 52, ry + 30, 5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = theme.title;
        c.font = `600 21px ${fontSans}`;
        const tLine = wrapCanvasLines(c, ms.title || '', CARD_W - 210, 1)[0];
        c.fillText(tLine, PAD + 70, ry + 37);
        c.textAlign = 'right';
        c.fillStyle = theme.muted;
        c.font = `400 18px ${fontSans}`;
        c.fillText(ms.date || '', PAD + CARD_W - 46, ry + 36);
        c.textAlign = 'left';
      });
      y += milestoneH + gap;
    }

    drawRoundedRectPath(c, PAD, y, CARD_W, summaryH, 22);
    c.fillStyle = theme.cardBg;
    c.fill();
    c.strokeStyle = theme.cardBorder;
    c.lineWidth = 1.5;
    c.stroke();

    c.fillStyle = theme.accent;
    c.font = `700 24px ${fontSans}`;
    c.fillText('💬 阶段复盘亮点与导师寄语', PAD + 30, y + 46);

    c.fillStyle = theme.text;
    c.font = `400 24px ${fontSans}`;
    summaryLines.forEach((ln, idx) => {
      c.fillText(ln, PAD + 32, y + 92 + idx * 38);
    });
    y += summaryH + 36;

    if (cfg.showFooter) {
      c.fillStyle = theme.footerBg;
      c.fillRect(0, y, W, footerH);
      c.fillStyle = theme.accent;
      c.fillRect(0, y, W, 3);

      c.fillStyle = '#FFF7EC';
      c.font = `700 28px ${fontSans}`;
      c.fillText(cfg.studioName || '果石空间工作室', PAD, y + 66);

      c.fillStyle = '#E2B678';
      c.font = `500 21px ${fontSans}`;
      const mentorLine = `主理导师：${cfg.mentorName || '首席顾问'}${cfg.contactText ? '  ｜  ' + cfg.contactText : ''}`;
      c.fillText(wrapCanvasLines(c, mentorLine, CARD_W, 1)[0], PAD, y + 108);

      c.fillStyle = '#A89B8B';
      c.font = `400 20px ${fontSans}`;
      c.fillText(cfg.footerCta || '私信回复「陪跑」，预约 1 对 1 商业定位深度诊断', PAD, y + 148);
    } else {
      c.textAlign = 'center';
      c.fillStyle = theme.muted;
      c.font = `400 18px ${fontSans}`;
      c.fillText(`${cfg.studioName || '果石空间'} · 阶段复盘战报`, W / 2, y + 36);
      c.textAlign = 'left';
    }
  }

  function openStageReportModal(proj, ctx) {
    const { state, API, WF, escapeHtml, showToast, openModal, closeModal, getActiveTenantId, renderShell } = ctx;
    if (!proj) return;
    const stats = WF.calcProjectStats(proj);
    const tenant = state.studioData.tenant || {};
    const brand = state.studioData.brandConfig || tenant.brandConfig || {};
    const studioName = brand.brandName || tenant.studioName || '果石空间工作室';
    const mentorName = brand.mentorName || tenant.mentorName || proj.ownerName || '首席导师';
    const contactText = brand.wechat ? `微信：${brand.wechat}` : (brand.phone ? `电话：${brand.phone}` : '');
    const m = proj.metrics || {};
    const todayStr = new Date().toISOString().slice(0, 10);

    const sessions = Array.isArray(proj.sessions) ? proj.sessions : [];
    const deliverables = Array.isArray(proj.deliverables) ? proj.deliverables : [];
    const milestones = [];
    sessions.slice(-3).reverse().forEach(s => {
      milestones.push({ title: `第 ${s.sessionNo || 1} 次辅导：${s.title || '1V1 深度陪跑'}`, date: String(s.date || '').slice(0, 10) });
    });
    if (milestones.length < 3) {
      deliverables.slice(0, 3 - milestones.length).forEach(d => {
        milestones.push({ title: `交付成果：${d.title || d.name || '定制方案'}`, date: String(d.date || '').slice(0, 10) });
      });
    }

    const maskedName = maskStudentName(proj.name);
    const rawSummary = m.highlightSummary || `${proj.name}（${proj.industry || '商业实战'}）已完成 ${stats.taskDone}/${stats.taskTotal} 项陪跑节点与 ${sessions.length} 次 1 对 1 深度辅导，商业定位与转化链路持续升级。`;
    const applyMaskToText = (text, shouldMask) => {
      if (!text || !proj.name || !maskedName || proj.name === maskedName) return text;
      return shouldMask ? text.split(proj.name).join(maskedName) : text.split(maskedName).join(proj.name);
    };
    const defaultSummary = applyMaskToText(rawSummary, true);

    const html = `
      <div style="display:grid;grid-template-columns:minmax(0,280px) minmax(0,1fr);gap:18px;align-items:start;">
        <div style="background:#F4EFE7;border-radius:14px;padding:12px;max-height:66vh;overflow-y:auto;text-align:center;border:1px solid #E8DEC8;">
          <canvas id="stageReportCanvas" style="width:100%;height:auto;border-radius:10px;box-shadow:0 8px 24px rgba(30,24,19,0.18);display:block;"></canvas>
        </div>
        <div style="min-width:0;">
          <div class="form-group">
            <label class="form-label">战报视觉风格</label>
            <div class="pill-tabs" id="repThemeTabs">
              <button type="button" class="pill-tab active" data-theme="gold">暖金尊享</button>
              <button type="button" class="pill-tab" data-theme="ivory">象牙雅白</button>
              <button type="button" class="pill-tab" data-theme="obsidian">黑曜典藏</button>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">战报主标题</label>
            <input type="text" class="form-control" id="repTitle" value="阶段陪跑复盘战报" maxlength="20">
          </div>
          <div class="form-group" style="display:flex;gap:18px;align-items:center;flex-wrap:wrap;">
            <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;margin:0;">
              <input type="checkbox" id="repMaskName" checked> 姓名脱敏（显示为「${escapeHtml(maskedName)}」）
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;margin:0;">
              <input type="checkbox" id="repShowFooter" checked> 显示底部工作室引流名片
            </label>
          </div>
          <div class="form-group">
            <label class="form-label">阶段复盘亮点 / 导师寄语</label>
            <textarea class="form-control" id="repSummary" rows="4">${escapeHtml(defaultSummary)}</textarea>
          </div>
          <div class="form-group">
            <label class="form-label">底部引流引导语</label>
            <input type="text" class="form-control" id="repFooterCta" value="私信回复「陪跑」，预约 1 对 1 商业定位深度诊断">
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:14px;">
            <button type="button" class="btn btn-primary" id="btnDownloadStageReport" style="width:100%;">📥 一键下载朋友圈高清长图 (PNG)</button>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <button type="button" class="btn btn-outline btn-sm" id="btnCopyMomentsText" style="flex:1 1 130px;justify-content:center;">📋 复制朋友圈配文</button>
              <button type="button" class="btn btn-outline btn-sm" id="btnSaveReportToCase" style="flex:1 1 130px;justify-content:center;">✨ 沉淀到成功案例库</button>
            </div>
          </div>
        </div>
      </div>
    `;
    openModal(`🏆 阶段复盘战报 · ${proj.name}`, html);

    let currentTheme = 'gold';
    const canvas = document.getElementById('stageReportCanvas');
    const getCfg = () => {
      const masked = document.getElementById('repMaskName').checked;
      return {
        theme: currentTheme,
        studioName,
        mentorName,
        contactText,
        dateText: todayStr,
        reportTitle: document.getElementById('repTitle').value.trim() || '阶段陪跑复盘战报',
        displayName: masked ? maskedName : proj.name,
        stepName: proj.stepName || '陪跑进行中',
        industry: proj.industry || '商业增长',
        productName: proj.productName || proj.type || '年度陪跑全案',
        taskPercent: stats.taskPercent,
        taskDone: stats.taskDone,
        taskTotal: stats.taskTotal,
        pipeDone: stats.pipeDone,
        pipeTotal: stats.pipeTotal,
        sessionCount: sessions.length,
        deliverableCount: deliverables.length,
        metricCards: [
          { label: '核心客单价', before: m.ticketBefore, after: m.ticketAfter },
          { label: '产品毛利率', before: m.marginBefore, after: m.marginAfter },
          { label: '阶段业绩/营收', before: m.revenueBefore, after: m.revenueAfter },
          { label: '私域成交转化', before: m.conversionBefore, after: m.conversionAfter }
        ],
        milestones,
        summary: document.getElementById('repSummary').value.trim(),
        showFooter: document.getElementById('repShowFooter').checked,
        footerCta: document.getElementById('repFooterCta').value.trim()
      };
    };

    const redraw = () => { if (canvas) drawStageReportCanvas(canvas, getCfg()); };
    redraw();

    document.querySelectorAll('#repThemeTabs .pill-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        currentTheme = btn.dataset.theme;
        document.querySelectorAll('#repThemeTabs .pill-tab').forEach(b => b.classList.toggle('active', b === btn));
        redraw();
      });
    });
    ['repTitle', 'repSummary', 'repFooterCta'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', redraw);
    });
    const repMaskEl = document.getElementById('repMaskName');
    if (repMaskEl) {
      repMaskEl.addEventListener('change', () => {
        const sumEl = document.getElementById('repSummary');
        if (sumEl) sumEl.value = applyMaskToText(sumEl.value, repMaskEl.checked);
        redraw();
      });
    }
    const repShowFooterEl = document.getElementById('repShowFooter');
    if (repShowFooterEl) repShowFooterEl.addEventListener('change', redraw);

    document.getElementById('btnDownloadStageReport').addEventListener('click', () => {
      const cfg = getCfg();
      drawStageReportCanvas(canvas, cfg);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png', 1.0);
      a.download = `${cfg.displayName}_阶段复盘战报_${todayStr}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('朋友圈高清战报长图已开始下载');
    });

    document.getElementById('btnCopyMomentsText').addEventListener('click', async () => {
      const cfg = getCfg();
      const lines = [
        `🏆【${cfg.studioName} · 学员阶段复盘战报】`,
        `恭喜 ${cfg.industry} 的「${cfg.displayName}」顺利推进至【${cfg.stepName}】！`,
        `✅ 已完成 ${cfg.taskDone}/${cfg.taskTotal} 项陪跑节点（${cfg.taskPercent}%）· 深度 1V1 辅导 ${cfg.sessionCount} 次`,
        cfg.summary,
        `——`,
        cfg.footerCta || '私信预约 1 对 1 商业定位诊断'
      ];
      const txt = lines.filter(Boolean).join('\n');
      try {
        await navigator.clipboard.writeText(txt);
        showToast('朋友圈配文已复制，直接粘贴配图即可发布');
      } catch (_) {
        showToast('请手动复制战报配文');
      }
    });

    document.getElementById('btnSaveReportToCase').addEventListener('click', async () => {
      const btn = document.getElementById('btnSaveReportToCase');
      const cfg = getCfg();
      btn.disabled = true;
      btn.textContent = '沉淀中...';
      try {
        const metricHighlight = [m.ticketAfter && `客单：${m.ticketAfter}`, m.revenueAfter && `营收：${m.revenueAfter}`].filter(Boolean).join(' ｜ ') || `陪跑进度 ${cfg.taskPercent}%`;
        const res = await API.manageCase(getActiveTenantId(), 'save', {
          nickname: cfg.displayName,
          industry: cfg.industry,
          productId: proj.productId || '',
          productName: cfg.productName,
          title: `${cfg.displayName} · ${cfg.reportTitle}`,
          content: cfg.summary,
          metricHighlight,
          tags: ['阶段战报', cfg.industry].filter(Boolean),
          status: 'approved',
          featuredOnSite: true
        });
        if (res && res.caseItem) {
          const list = state.studioData.cases || [];
          list.unshift(res.caseItem);
          state.studioData.cases = list;
        }
        showToast('已一键沉淀至「成功案例库」并推荐上首页');
        closeModal();
        renderShell();
      } catch (err) {
        showToast(err.message || '沉淀案例失败');
        btn.disabled = false;
        btn.textContent = '✨ 沉淀到成功案例库';
      }
    });
  }

  // ==================== 5. 服务内容：工作室公共资料库 ====================
  const LIBRARY_CATEGORIES = ['全案模板', '成交话术', '运营SOP', '表格工具', '案例PPT', '课件资料', '音视频课'];

  function resolveStudioStorageUsage(state) {
    if (state && state.studioData && state.studioData.storageUsage) {
      return state.studioData.storageUsage;
    }
    const docs = (state && state.studioData && state.studioData.libraryDocs) || [];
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
    docs.forEach((d, idx) => d && d.nodeType !== 'folder' && track(d.fileId, d.fileSize, `lib_${d.id || idx}`, 'library'));
    ((state && state.studioData && state.studioData.products) || []).forEach((p, pidx) => {
      ((p && p.stages) || []).forEach((st, sidx) => {
        ((st && st.nodes) || []).forEach((nd, nidx) => {
          ((nd && nd.attachments) || []).forEach((att, aidx) => att && track(att.fileId, att.fileSize, `att_${p.id || pidx}_${sidx}_${nidx}_${aidx}`, 'course'));
        });
      });
    });
    ((state && state.studioData && state.studioData.projects) || []).forEach((proj, jidx) => {
      ((proj && proj.deliverables) || []).forEach((dl, didx) => dl && track(dl.fileId, dl.fileSize, `dl_${proj.id || jidx}_${didx}`, 'deliverable'));
    });
    const quotaBytes = 10 * 1024 * 1024 * 1024;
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

  function getLibraryFolderMap(allDocs) {
    const map = new Map();
    (Array.isArray(allDocs) ? allDocs : []).forEach(d => {
      if (d && d.nodeType === 'folder' && d.id) map.set(d.id, d);
    });
    return map;
  }

  function getLibraryFolderTrail(allDocs, folderId) {
    const map = getLibraryFolderMap(allDocs);
    const trail = [];
    let cur = String(folderId || '').trim();
    const visited = new Set();
    while (cur && map.has(cur) && !visited.has(cur) && trail.length < 20) {
      visited.add(cur);
      const f = map.get(cur);
      trail.unshift(f);
      cur = String(f.parentId || '').trim();
    }
    return trail;
  }

  function getLibraryFolderPathLabel(allDocs, folderId) {
    const trail = getLibraryFolderTrail(allDocs, folderId);
    return trail.map(f => f.title).join(' / ');
  }

  function getDescendantFolderIds(allDocs, rootFolderId) {
    const folders = (Array.isArray(allDocs) ? allDocs : []).filter(d => d && d.nodeType === 'folder');
    const result = new Set();
    const queue = [String(rootFolderId || '')];
    while (queue.length > 0) {
      const pid = queue.shift();
      folders.forEach(f => {
        if (String(f.parentId || '') === pid && !result.has(f.id)) {
          result.add(f.id);
          queue.push(f.id);
        }
      });
    }
    return result;
  }

  function buildLibraryFolderOptions(allDocs, excludeFolderId = '') {
    const folders = (Array.isArray(allDocs) ? allDocs : []).filter(d => d && d.nodeType === 'folder');
    const excluded = new Set();
    if (excludeFolderId) {
      excluded.add(excludeFolderId);
      getDescendantFolderIds(allDocs, excludeFolderId).forEach(id => excluded.add(id));
    }
    const opts = [{ id: '', label: '全部资料（根目录）', depth: 0 }];
    const walk = (parentId, depth) => {
      const children = folders
        .filter(f => String(f.parentId || '') === parentId && !excluded.has(f.id))
        .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'zh-CN'));
      children.forEach(f => {
        const prefix = depth > 0 ? `${'　'.repeat(depth)}└─ ` : '📁 ';
        opts.push({ id: f.id, label: `${prefix}${f.title}`, depth });
        walk(f.id, depth + 1);
      });
    };
    walk('', 0);
    return opts;
  }

  function countLibraryFolderItems(allDocs, folderId) {
    let subFolders = 0;
    let files = 0;
    (Array.isArray(allDocs) ? allDocs : []).forEach(d => {
      if (!d) return;
      if (d.nodeType === 'folder' && String(d.parentId || '') === folderId) subFolders += 1;
      else if (d.nodeType !== 'folder' && String(d.folderId || '') === folderId) files += 1;
    });
    return { subFolders, files, total: subFolders + files };
  }

  function openLibraryCreateFolderModal(parentId, container, ctx) {
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    const tid = ctx.getActiveTenantId();
    const allDocs = state.studioData.libraryDocs || [];
    const parentLabel = getLibraryFolderPathLabel(allDocs, parentId) || '全部资料（根目录）';

    openModal(
      '新建文件夹',
      `
        <div class="form-group">
          <label class="form-label">所属目录</label>
          <div style="padding:8px 12px;background:#faf7f1;border:1px solid #e7dfd2;border-radius:8px;font-size:13px;color:#4a3f35;">📁 ${escapeHtml(parentLabel)}</div>
        </div>
        <div class="form-group">
          <label class="form-label">文件夹名称 *</label>
          <input id="libNewFolderName" class="form-control" maxlength="60" placeholder="例如：第一期课件 / 试听视频 / 模板资料" />
        </div>
      `,
      `<button type="button" class="btn btn-outline" id="mCancel">取消</button><button type="button" class="btn btn-primary" id="mCreateFolder">确认创建</button>`
    );

    const nameInp = document.getElementById('libNewFolderName');
    const saveBtn = document.getElementById('mCreateFolder');
    setTimeout(() => nameInp && nameInp.focus(), 30);
    document.getElementById('mCancel').addEventListener('click', closeModal);
    const submit = async () => {
      const title = (nameInp.value || '').trim();
      if (!title) { showToast('请输入文件夹名称'); return; }
      saveBtn.disabled = true;
      saveBtn.textContent = '创建中...';
      try {
        const res = await API.manageLibrary(tid, 'createFolder', { title, parentId: parentId || '' });
        if (res && res.doc) replaceLibraryDocInState(state, res.doc);
        closeModal();
        renderLibraryView(container, ctx);
        showToast(`已创建文件夹「${title}」`);
      } catch (err) {
        showToast((err && err.message) || '创建文件夹失败');
        saveBtn.disabled = false;
        saveBtn.textContent = '确认创建';
      }
    };
    saveBtn.addEventListener('click', submit);
    nameInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  }

  function openLibraryRenameModal(item, container, ctx) {
    if (!item) return;
    const isFolder = item.nodeType === 'folder';
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    const tid = ctx.getActiveTenantId();

    openModal(
      isFolder ? '重命名文件夹' : '重命名文件',
      `
        <div class="form-group">
          <label class="form-label">${isFolder ? '文件夹名称 *' : '文件名称 *'}</label>
          <input id="libRenameInp" class="form-control" maxlength="${isFolder ? 60 : 120}" value="${escapeHtml(item.title || '')}" />
          ${!isFolder && item.fileExt ? `<div style="font-size:11.5px;color:#7a6f64;margin-top:6px;">将自动保留原文件扩展名 <code>.${escapeHtml(item.fileExt)}</code></div>` : ''}
        </div>
      `,
      `<button type="button" class="btn btn-outline" id="mCancel">取消</button><button type="button" class="btn btn-primary" id="mConfirmRename">保存新名称</button>`
    );

    const inp = document.getElementById('libRenameInp');
    const saveBtn = document.getElementById('mConfirmRename');
    setTimeout(() => { if (inp) { inp.focus(); inp.select(); } }, 30);
    document.getElementById('mCancel').addEventListener('click', closeModal);
    const submit = async () => {
      const title = (inp.value || '').trim();
      if (!title) { showToast('名称不能为空'); return; }
      if (title === String(item.title || '').trim()) { closeModal(); return; }
      saveBtn.disabled = true;
      saveBtn.textContent = '保存中...';
      try {
        const res = await API.manageLibrary(tid, 'rename', { id: item.id, title });
        if (res && res.doc) replaceLibraryDocInState(state, res.doc);
        closeModal();
        renderLibraryView(container, ctx);
        showToast('重命名成功');
      } catch (err) {
        showToast((err && err.message) || '重命名失败');
        saveBtn.disabled = false;
        saveBtn.textContent = '保存新名称';
      }
    };
    saveBtn.addEventListener('click', submit);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  }

  function openLibraryMoveModal(item, container, ctx) {
    if (!item) return;
    const isFolder = item.nodeType === 'folder';
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    const tid = ctx.getActiveTenantId();
    const allDocs = state.studioData.libraryDocs || [];
    const currentParentId = isFolder ? String(item.parentId || '') : String(item.folderId || '');
    const options = buildLibraryFolderOptions(allDocs, isFolder ? item.id : '');

    openModal(
      `移动${isFolder ? '文件夹' : '文件'} · ${item.title}`,
      `
        <div class="form-group">
          <label class="form-label">选择目标文件夹</label>
          <select id="libMoveTargetSel" class="form-control">
            ${options.map(opt => `<option value="${escapeHtml(opt.id)}" ${opt.id === currentParentId ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`).join('')}
          </select>
          <div style="font-size:11.5px;color:#7a6f64;margin-top:6px;">选择「全部资料（根目录）」可将${isFolder ? '文件夹' : '文件'}移出到最外层。</div>
        </div>
      `,
      `<button type="button" class="btn btn-outline" id="mCancel">取消</button><button type="button" class="btn btn-primary" id="mConfirmMove">确认移动</button>`
    );

    const sel = document.getElementById('libMoveTargetSel');
    const saveBtn = document.getElementById('mConfirmMove');
    document.getElementById('mCancel').addEventListener('click', closeModal);
    saveBtn.addEventListener('click', async () => {
      const targetFolderId = sel ? String(sel.value || '') : '';
      if (targetFolderId === currentParentId) { closeModal(); return; }
      saveBtn.disabled = true;
      saveBtn.textContent = '移动中...';
      try {
        const res = await API.manageLibrary(tid, 'move', { id: item.id, targetFolderId });
        if (res && res.doc) replaceLibraryDocInState(state, res.doc);
        closeModal();
        renderLibraryView(container, ctx);
        const destLabel = targetFolderId ? (getLibraryFolderPathLabel(state.studioData.libraryDocs || [], targetFolderId) || '目标文件夹') : '根目录';
        showToast(`已移动到「${destLabel}」`);
      } catch (err) {
        showToast((err && err.message) || '移动失败');
        saveBtn.disabled = false;
        saveBtn.textContent = '确认移动';
      }
    });
  }

  function renderLibraryView(container, ctx) {
    const { state, API, escapeHtml, showToast } = ctx;
    const allDocs = state.studioData.libraryDocs || [];
    const folderMap = getLibraryFolderMap(allDocs);
    const tid = ctx.getActiveTenantId();
    const catFilter = state.svcLibraryCategory || '';
    const kw = (state.svcLibrarySearch || '').trim().toLowerCase();
    let currentFolderId = String(state.svcLibraryFolderId || '');
    if (currentFolderId && !folderMap.has(currentFolderId)) {
      currentFolderId = '';
      state.svcLibraryFolderId = '';
    }
    const isFiltering = !!(kw || catFilter);
    const usage = resolveStudioStorageUsage(state);
    const usageBarColor = usage.usagePercent >= 95 ? '#dc2626' : (usage.usagePercent >= 80 ? '#d97706' : '#8d6238');
    const breadcrumb = getLibraryFolderTrail(allDocs, currentFolderId);

    const currentFolders = allDocs
      .filter(d => d && d.nodeType === 'folder' && String(d.parentId || '') === currentFolderId)
      .filter(f => !kw || String(f.title || '').toLowerCase().includes(kw))
      .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'zh-CN'));

    const allFiles = allDocs.filter(d => d && d.nodeType !== 'folder');
    const filteredFiles = allFiles.filter(d => {
      const fId = String(d.folderId || '');
      const validFolderId = fId && folderMap.has(fId) ? fId : '';
      if (!isFiltering && validFolderId !== currentFolderId) return false;
      if (catFilter && d.category !== catFilter) return false;
      if (kw && !`${d.title} ${d.fileName || ''} ${d.summary || ''} ${d.category || ''}`.toLowerCase().includes(kw)) return false;
      return true;
    });

    const canDelete = ctx.canManageCurrentStudio();

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="font-size:16px;">工作室公共资料库</h3>
            <div style="font-size:12px;color:#7a6f64;">支持文档与图片（≤50MB）及 MP4 / MP3 / M4A 音视频（≤200MB）云存储直传，支持文件夹分类整理、改名、移动及课程引用。</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="padding:5px 11px;border-radius:8px;border:1px solid #e7dfd2;background:#faf7f1;font-size:12px;font-weight:600;color:#4a3f35;">${formatFileSize(usage.usedBytes)} / ${formatFileSize(usage.quotaBytes)}</span>
            <button type="button" class="btn btn-outline btn-sm" id="btnLibNewFolder">📁 新建文件夹</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnLibUploadNew">+ 上传课件/音视频</button>
          </div>
        </div>
        <div style="background:#faf7f1;border:1px solid #e7dfd2;border-radius:10px;padding:10px 14px;margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:#4a3f35;margin-bottom:6px;">
            <span><strong>工作室云存储空间：</strong>已用 ${formatFileSize(usage.usedBytes)} / ${formatFileSize(usage.quotaBytes)}（${usage.usagePercent}%）</span>
            <span style="color:#7a6f64;">资料库 ${usage.libraryCount} · 课程附件 ${usage.courseAttachmentCount} · 交付物 ${usage.deliverableCount}</span>
          </div>
          <div style="width:100%;height:7px;background:#eadfce;border-radius:999px;overflow:hidden;">
            <div style="width:${Math.min(100, Math.max(0, usage.usagePercent))}%;height:100%;background:${usageBarColor};border-radius:999px;transition:width .25s;"></div>
          </div>
        </div>
        <div class="filter-bar" style="margin-bottom:0;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <input id="libSearchInp" class="form-control" style="width:220px;padding:6px 10px;font-size:13px;" placeholder="搜索标题 / 文件名 / 摘要..." value="${escapeHtml(state.svcLibrarySearch || '')}" />
            <select id="libCatSel" class="form-control" style="width:auto;padding:6px 10px;font-size:13px;">
              <option value="">分类：全部</option>
              ${LIBRARY_CATEGORIES.map(c => `<option value="${c}" ${catFilter === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="btnLibClear">清空</button>
          </div>
          <div style="font-size:12px;color:#7a6f64;">${isFiltering ? `全局筛选结果：${filteredFiles.length} 份文件` : `当前目录：${currentFolders.length} 个文件夹 · ${filteredFiles.length} 份文件`}（公开 ${filteredFiles.filter(x => x.isPublic).length} 份）</div>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:${currentFolders.length > 0 ? '12px' : '0'};">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13px;">
            <button type="button" class="btn btn-outline btn-sm js-lib-crumb" data-folder="" style="padding:3px 9px;${!currentFolderId ? 'background:#241e1a;color:#fff;border-color:#241e1a;' : ''}">全部资料</button>
            ${breadcrumb.map((f, idx) => `
              <span style="color:#b0a396;">/</span>
              <button type="button" class="btn btn-outline btn-sm js-lib-crumb" data-folder="${escapeHtml(f.id)}" style="padding:3px 9px;${idx === breadcrumb.length - 1 ? 'background:#241e1a;color:#fff;border-color:#241e1a;' : ''}">📁 ${escapeHtml(f.title)}</button>
            `).join('')}
          </div>
          ${currentFolderId ? `<button type="button" class="btn btn-outline btn-sm" id="btnLibParentDir" style="padding:3px 10px;">← 返回上一级</button>` : '<span style="font-size:12px;color:#9a8f84;">点击文件夹进入，支持多层分类</span>'}
        </div>

        ${currentFolders.length > 0 ? `
          <div style="font-size:12px;color:#7a6f64;margin-bottom:8px;font-weight:600;">文件夹（${currentFolders.length}）</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;">
            ${currentFolders.map(f => {
              const cnt = countLibraryFolderItems(allDocs, f.id);
              const metaText = cnt.total === 0 ? '空文件夹' : `${cnt.files} 份文件${cnt.subFolders > 0 ? ` · ${cnt.subFolders} 个子文件夹` : ''}`;
              return `
                <div class="js-lib-folder-card" data-id="${escapeHtml(f.id)}" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border:1px solid #e7dfd2;border-radius:10px;background:#fcfaf6;cursor:pointer;transition:border-color .15s;">
                  <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                    <div style="width:34px;height:34px;border-radius:8px;background:#f3eadc;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;">📁</div>
                    <div style="min-width:0;flex:1;">
                      <div style="font-size:13.5px;font-weight:700;color:#241e1a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(f.title)}">${escapeHtml(f.title)}</div>
                      <div style="font-size:11.5px;color:#8c7f72;margin-top:2px;">${metaText}</div>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
                    <button type="button" class="btn btn-outline btn-sm js-lib-folder-rename" data-id="${escapeHtml(f.id)}" style="padding:2px 6px;font-size:11px;" title="重命名文件夹">改名</button>
                    <button type="button" class="btn btn-outline btn-sm js-lib-folder-move" data-id="${escapeHtml(f.id)}" style="padding:2px 6px;font-size:11px;" title="移动文件夹">移动</button>
                    ${canDelete ? `<button type="button" class="btn btn-danger btn-sm js-lib-folder-del" data-id="${escapeHtml(f.id)}" style="padding:2px 6px;font-size:11px;" title="删除文件夹">删除</button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : ''}
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div style="font-size:13px;font-weight:700;color:#241e1a;">${isFiltering ? '匹配的文件' : (currentFolderId ? `「${escapeHtml(breadcrumb[breadcrumb.length - 1].title)}」中的文件` : '根目录文件')}</div>
          <div style="font-size:12px;color:#8c7f72;">支持改名、移动到任意文件夹、编辑属性与删除</div>
        </div>
        <table class="data-table">
          <thead><tr><th>资料标题 / 原文件名</th><th>格式</th><th>分类</th><th>大小 / 上传人</th><th>小程序公开展示</th><th>操作</th></tr></thead>
          <tbody>
            ${filteredFiles.length === 0 ? `<tr><td colspan="6" style="text-align:center;color:#999;padding:34px;">${isFiltering ? '未找到匹配的文件，请尝试更换搜索条件' : '当前目录暂无文件，点击右上角「+ 上传课件/音视频」上传，或将其他目录的文件移动到此处'}</td></tr>` : filteredFiles.map(d => {
              const pathLabel = isFiltering ? getLibraryFolderPathLabel(allDocs, d.folderId) : '';
              return `
              <tr>
                <td>
                  <strong>${escapeHtml(d.title)}</strong>
                  ${pathLabel ? `<span style="margin-left:6px;padding:1px 6px;border-radius:4px;background:#f3eadc;color:#6f5133;font-size:11px;">📁 ${escapeHtml(pathLabel)}</span>` : ''}
                  <div style="font-size:11.5px;color:#7a6f64;margin-top:2px;">${escapeHtml(d.fileName || '')}${d.summary ? ` · ${escapeHtml(d.summary)}` : ''}</div>
                </td>
                <td><span class="badge badge-gold">${escapeHtml(fileExtBadge(d.fileName || d.fileUrl))}</span></td>
                <td>${escapeHtml(d.category || '课件资料')}</td>
                <td style="font-size:12px;">${formatFileSize(d.fileSize)}<div style="color:#9a8f84;">${escapeHtml(d.uploadBy || '导师')}</div></td>
                <td>
                  <label class="switch-toggle">
                    <input type="checkbox" class="js-lib-public" data-id="${escapeHtml(d.id)}" ${d.isPublic ? 'checked' : ''} />
                    <span class="switch-track"></span>
                    <span>${d.isPublic ? '公开' : '仅内部'}</span>
                  </label>
                </td>
                <td style="white-space:nowrap;">
                  <button type="button" class="btn btn-outline btn-sm js-lib-open" data-id="${escapeHtml(d.id)}">打开/下载</button>
                  <button type="button" class="btn btn-outline btn-sm js-lib-rename" data-id="${escapeHtml(d.id)}">改名</button>
                  <button type="button" class="btn btn-outline btn-sm js-lib-move" data-id="${escapeHtml(d.id)}">移动</button>
                  <button type="button" class="btn btn-outline btn-sm js-lib-edit" data-id="${escapeHtml(d.id)}">编辑</button>
                  ${canDelete ? `<button type="button" class="btn btn-danger btn-sm js-lib-del" data-id="${escapeHtml(d.id)}">删除</button>` : ''}
                </td>
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('btnLibNewFolder').addEventListener('click', () => openLibraryCreateFolderModal(currentFolderId, container, ctx));
    document.getElementById('btnLibUploadNew').addEventListener('click', () => openLibraryUploadModal(null, ctx, currentFolderId));
    document.getElementById('libSearchInp').addEventListener('input', e => {
      state.svcLibrarySearch = e.target.value;
      renderLibraryView(container, ctx);
    });
    document.getElementById('libCatSel').addEventListener('change', e => {
      state.svcLibraryCategory = e.target.value;
      renderLibraryView(container, ctx);
    });
    document.getElementById('btnLibClear').addEventListener('click', () => {
      state.svcLibrarySearch = '';
      state.svcLibraryCategory = '';
      renderLibraryView(container, ctx);
    });
    container.querySelectorAll('.js-lib-crumb').forEach(b => b.addEventListener('click', () => {
      state.svcLibraryFolderId = b.dataset.folder || '';
      renderLibraryView(container, ctx);
    }));
    const backParentBtn = document.getElementById('btnLibParentDir');
    if (backParentBtn) {
      backParentBtn.addEventListener('click', () => {
        const curFolder = folderMap.get(currentFolderId);
        state.svcLibraryFolderId = curFolder ? String(curFolder.parentId || '') : '';
        renderLibraryView(container, ctx);
      });
    }
    container.querySelectorAll('.js-lib-folder-card').forEach(card => card.addEventListener('click', e => {
      if (e.target && e.target.closest('button')) return;
      state.svcLibraryFolderId = card.dataset.id || '';
      state.svcLibrarySearch = '';
      renderLibraryView(container, ctx);
    }));
    container.querySelectorAll('.js-lib-folder-rename').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const hit = allDocs.find(x => x.id === b.dataset.id);
      if (hit) openLibraryRenameModal(hit, container, ctx);
    }));
    container.querySelectorAll('.js-lib-folder-move').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const hit = allDocs.find(x => x.id === b.dataset.id);
      if (hit) openLibraryMoveModal(hit, container, ctx);
    }));
    container.querySelectorAll('.js-lib-folder-del').forEach(b => b.addEventListener('click', async e => {
      e.stopPropagation();
      const hit = allDocs.find(x => x.id === b.dataset.id);
      if (!hit) return;
      const cnt = countLibraryFolderItems(allDocs, hit.id);
      const tip = cnt.total > 0
        ? `确认删除文件夹「${hit.title}」吗？\n其中的 ${cnt.files} 份文件和 ${cnt.subFolders} 个子文件夹会自动移回上一级目录，不会丢失。`
        : `确认删除空文件夹「${hit.title}」吗？`;
      if (!confirm(tip)) return;
      try {
        const delRes = await API.manageLibrary(tid, 'delete', { id: hit.id });
        const fallbackId = (delRes && delRes.fallbackFolderId !== undefined) ? String(delRes.fallbackFolderId || '') : String(hit.parentId || '');
        state.studioData.libraryDocs = (state.studioData.libraryDocs || [])
          .filter(x => x.id !== hit.id)
          .map(x => {
            if (x && x.nodeType === 'folder' && String(x.parentId || '') === hit.id) return { ...x, parentId: fallbackId };
            if (x && x.nodeType !== 'folder' && String(x.folderId || '') === hit.id) return { ...x, folderId: fallbackId };
            return x;
          });
        if (state.svcLibraryFolderId === hit.id) state.svcLibraryFolderId = fallbackId;
        renderLibraryView(container, ctx);
        showToast(cnt.total > 0 ? '文件夹已删除，原目录内文件已移回上一级' : '文件夹已删除');
      } catch (err) { showToast(err.message); }
    }));

    container.querySelectorAll('.js-lib-public').forEach(inp => inp.addEventListener('change', async () => {
      try {
        const res = await API.manageLibrary(tid, 'togglePublic', { id: inp.dataset.id });
        if (res && res.doc) replaceLibraryDocInState(state, res.doc);
        renderLibraryView(container, ctx);
        showToast(res.doc.isPublic ? '已设为小程序公开查阅' : '已设为仅课程引用/内部');
      } catch (err) { showToast(err.message); }
    }));
    container.querySelectorAll('.js-lib-open').forEach(b => b.addEventListener('click', () => {
      const hit = allDocs.find(x => x.id === b.dataset.id);
      if (hit) openPcAttachmentFile(hit, ctx);
    }));
    container.querySelectorAll('.js-lib-rename').forEach(b => b.addEventListener('click', () => {
      const hit = allDocs.find(x => x.id === b.dataset.id);
      if (hit) openLibraryRenameModal(hit, container, ctx);
    }));
    container.querySelectorAll('.js-lib-move').forEach(b => b.addEventListener('click', () => {
      const hit = allDocs.find(x => x.id === b.dataset.id);
      if (hit) openLibraryMoveModal(hit, container, ctx);
    }));
    container.querySelectorAll('.js-lib-edit').forEach(b => b.addEventListener('click', () => {
      const hit = allDocs.find(x => x.id === b.dataset.id);
      if (hit) openLibraryUploadModal(hit, ctx, hit.folderId || '');
    }));
    container.querySelectorAll('.js-lib-del').forEach(b => b.addEventListener('click', async () => {
      const hit = allDocs.find(x => x.id === b.dataset.id);
      if (!hit || !confirm(`确认删除资料「${hit.title}」吗？`)) return;
      try {
        const delRes = await API.manageLibrary(tid, 'delete', { id: hit.id });
        state.studioData.libraryDocs = (state.studioData.libraryDocs || []).filter(x => x.id !== hit.id);
        if (delRes && delRes.storageUsage) state.studioData.storageUsage = delRes.storageUsage;
        ctx.renderShell();
        showToast('资料已删除');
      } catch (err) { showToast(err.message); }
    }));
  }

  function openLibraryUploadModal(existing, ctx, defaultFolderId = '') {
    const isEdit = !!existing;
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    const tid = ctx.getActiveTenantId();
    const allDocs = state.studioData.libraryDocs || [];
    const folderOptions = buildLibraryFolderOptions(allDocs);
    const initialFolderId = isEdit ? String(existing.folderId || '') : String(defaultFolderId || state.svcLibraryFolderId || '');
    let uploadedFile = existing ? {
      fileName: existing.fileName || '',
      fileSize: existing.fileSize || 0,
      fileId: existing.fileId || '',
      fileUrl: existing.fileUrl || ''
    } : null;

    openModal(
      isEdit ? `编辑资料 · ${existing.title}` : '上传文档到公共资料库',
      `
        <div class="form-group" style="background:#faf7f1;border:1px dashed #d8cbb8;border-radius:10px;padding:12px;">
          <label class="form-label">选择本地文件（文档/图片 ≤50MB，MP4/MP3/M4A 音视频 ≤200MB，云存储直传）*</label>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <input type="file" id="libFileInp" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg,.webp,.mp4,.mov,.mp3,.m4a,.wav" style="flex:1;font-size:12px;" />
            <span id="libFileStatus" style="font-size:12px;color:#8d6238;font-weight:600;">${uploadedFile && uploadedFile.fileName ? `当前：${escapeHtml(uploadedFile.fileName)}` : '尚未选择文件'}</span>
          </div>
        </div>
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">文档标题 *</label><input id="libTitleInp" class="form-control" value="${escapeHtml(isEdit ? existing.title : '')}" placeholder="自动填充文件名，可自定义" /></div>
          <div class="form-group"><label class="form-label">资料分类</label>
            <select id="libCatModal" class="form-control">
              ${LIBRARY_CATEGORIES.map(c => `<option value="${c}" ${isEdit && existing.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">保存目录（文件夹）</label>
          <select id="libFolderSel" class="form-control">
            ${folderOptions.map(opt => `<option value="${escapeHtml(opt.id)}" ${opt.id === initialFolderId ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label class="form-label">简介说明（选填）</label><textarea id="libSumInp" class="form-control" style="min-height:66px;">${escapeHtml(isEdit ? (existing.summary || '') : '')}</textarea></div>
        <label style="display:inline-flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
          <input type="checkbox" id="libPubChk" ${(!isEdit || existing.isPublic) ? 'checked' : ''} />
          <span>在小程序「学习 → 工作室公开资料库」中展示供访客直接打开查阅</span>
        </label>
      `,
      `<button type="button" class="btn btn-outline" id="mCancel">取消</button><button type="button" class="btn btn-primary" id="mSaveLibDoc">保存文档</button>`
    );

    const fileInp = document.getElementById('libFileInp');
    const fileSt = document.getElementById('libFileStatus');
    const titleInp = document.getElementById('libTitleInp');
    const saveBtn = document.getElementById('mSaveLibDoc');

    fileInp.addEventListener('change', () => {
      const f = fileInp.files && fileInp.files[0];
      if (!f) return;
      const chk = validateUploadFileClient(f);
      if (!chk.ok) {
        showToast(chk.msg);
        fileInp.value = '';
        return;
      }
      fileSt.textContent = `已选：${f.name} (${formatFileSize(f.size)})`;
      if (!titleInp.value.trim()) {
        titleInp.value = f.name.replace(/\.[^.]+$/, '');
      }
    });

    document.getElementById('mCancel').addEventListener('click', closeModal);
    saveBtn.addEventListener('click', async () => {
      try {
        const f = fileInp.files && fileInp.files[0];
        if (f) {
          saveBtn.disabled = true;
          saveBtn.textContent = '申请直传中...';
          const up = await API.uploadDeliverableFile(tid, 'library', f, (p) => {
            const pct = typeof p === 'number' ? p : Number((p && (p.pct != null ? p.pct : p.percent)) || 0);
            const txt = pct >= 100 ? '保存链接中...' : `直传中 ${pct}%`;
            saveBtn.textContent = txt;
            fileSt.textContent = txt;
          });
          if (!up || !up.ok) throw new Error((up && up.msg) || '文件上传失败');
          uploadedFile = {
            fileName: up.fileName || f.name,
            fileSize: Number(up.fileSize) || f.size || 0,
            fileId: up.fileId || '',
            fileUrl: up.fileUrl || ''
          };
        }
        if (!uploadedFile || (!uploadedFile.fileId && !uploadedFile.fileUrl && !isEdit)) {
          throw new Error('请先选择要上传的文档文件');
        }
        const folderSel = document.getElementById('libFolderSel');
        const res = await API.manageLibrary(tid, 'save', {
          id: isEdit ? existing.id : '',
          folderId: folderSel ? String(folderSel.value || '') : '',
          title: titleInp.value.trim(),
          category: document.getElementById('libCatModal').value,
          summary: document.getElementById('libSumInp').value.trim(),
          isPublic: document.getElementById('libPubChk').checked,
          fileName: (uploadedFile && uploadedFile.fileName) || '',
          fileSize: (uploadedFile && uploadedFile.fileSize) || 0,
          fileId: (uploadedFile && uploadedFile.fileId) || '',
          fileUrl: (uploadedFile && uploadedFile.fileUrl) || ''
        });
        if (res && res.doc) replaceLibraryDocInState(state, res.doc);
        if (res && res.storageUsage) state.studioData.storageUsage = res.storageUsage;
        closeModal();
        ctx.renderShell();
        showToast('资料已保存到工作室资料库');
      } catch (err) {
        showToast((err && err.message) || '保存失败');
        saveBtn.disabled = false;
        saveBtn.textContent = '保存文档';
      }
    });
  }

  // ============================================================
  // ✍️ 电子合同（腾讯电子签官方直连：模板发起 / PDF 发起 / 状态同步 / 下载归档）
  // ============================================================
  async function renderContractsView(container, ctx) {
    const { state, API, escapeHtml, showToast, openModal, closeModal, copyText } = ctx;
    const tid = ctx.getActiveTenantId();
    container.innerHTML = `<div class="card" style="padding:36px;text-align:center;color:#8c8176;">正在加载腾讯电子签合同列表...</div>`;

    let data = null;
    try {
      data = await API.manageContract(tid, 'list');
    } catch (err) {
      container.innerHTML = `<div class="card" style="padding:28px;color:#b83227;">加载电子合同失败：${escapeHtml((err && err.message) || '请稍后重试')}</div>`;
      return;
    }
    if (state.view !== 'svc_contracts') return;

    const contracts = (data && Array.isArray(data.contracts)) ? data.contracts : [];
    const esignReady = !!(data && data.esignReady);
    const esignEnv = (data && data.esignEnv) || 'prod';
    const missingKeys = (data && Array.isArray(data.missingKeys)) ? data.missingKeys : [];
    const studioCfg = (data && data.studioEsignConfig) || {};

    const totalCount = contracts.length;
    const pendingCount = contracts.filter(c => c.status === 'pending').length;
    const signedCount = contracts.filter(c => c.status === 'signed').length;
    const closedCount = contracts.filter(c => ['rejected', 'expired', 'cancelled'].includes(c.status)).length;

    const statusBadge = (st) => {
      if (st === 'signed') return '<span class="pill" style="background:#eef7ed;color:#2e6b29;border:1px solid #c9dec2;">✓ 已签署完成</span>';
      if (st === 'pending') return '<span class="pill" style="background:#fff6e5;color:#9a5d10;border:1px solid #eed2a0;">⏳ 待学员签署</span>';
      if (st === 'rejected') return '<span class="pill" style="background:#fdeeed;color:#b83227;border:1px solid #f0b9b4;">✕ 已拒签</span>';
      if (st === 'expired') return '<span class="pill" style="background:#f3f1ee;color:#7a7066;border:1px solid #ded7ce;">已过期</span>';
      if (st === 'cancelled') return '<span class="pill" style="background:#f3f1ee;color:#7a7066;border:1px solid #ded7ce;">已作废</span>';
      return '<span class="pill">处理中</span>';
    };

    const signProvider = (studioCfg && studioCfg.signProvider) || 'native';
    const isNativeDefault = signProvider !== 'tencent';

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;padding:16px 20px;background:${isNativeDefault || esignReady ? '#f5faf4' : '#fff9ef'};border:1px solid ${isNativeDefault || esignReady ? '#cfe2cb' : '#eed5ab'};">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="font-size:14px;font-weight:700;color:${isNativeDefault || esignReady ? '#255a21' : '#8a5210'};">
              ${isNativeDefault
                ? '✅ 已启用内置在线签署（零费用 · 小程序手写签名 + 自动生成 PDF 归档）'
                : (esignReady
                  ? `✅ 已对接腾讯电子签（${esignEnv === 'test' ? '联调测试环境' : '正式生产环境'}）`
                  : '⚠️ 腾讯电子签密钥待配置（可在「协议模板与模式」中切回零成本内置签署）')}
            </div>
            <div style="font-size:12.5px;color:#6b625a;margin-top:4px;line-height:1.6;">
              ${isNativeDefault
                ? '学员在小程序「我的 → 我的电子合同」或扫码即可手写签名，签完自动合成标准 PDF 归档并计算 SHA-256 存证摘要，全程无第三方费用。'
                : (esignReady
                  ? `默认模板 ID：<code>${escapeHtml(studioCfg.templateId || '未配置（可上传 PDF 发起）')}</code>`
                  : `请在微信云开发控制台 → 云函数 <code>consultApi</code> → 环境变量中填入：<code>${escapeHtml(missingKeys.join('、'))}</code>。`)}
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="btnEsignCfg">⚙️ 协议模板与模式</button>
            ${!isNativeDefault ? '<button type="button" class="btn btn-outline btn-sm" id="btnEsignSyncAll">🔄 同步签署状态</button>' : ''}
            <button type="button" class="btn btn-primary btn-sm" id="btnEsignCreate">+ 发起电子合同</button>
          </div>
        </div>
      </div>

      <div class="kpi-grid" style="margin-bottom:16px;">
        <div class="kpi-card">
          <div class="kpi-label">累计发起合同</div>
          <div class="kpi-val">${totalCount}</div>
          <div class="kpi-sub">含小程序手写签与第三方电子签</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">待学员签署</div>
          <div class="kpi-val" style="color:#9a5d10;">${pendingCount}</div>
          <div class="kpi-sub">支持微信扫码或小程序一键签</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">已签署归档</div>
          <div class="kpi-val" style="color:#2e6b29;">${signedCount}</div>
          <div class="kpi-sub">已生成标准 PDF 与手写签名留存</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">已拒签 / 过期 / 作废</div>
          <div class="kpi-val" style="color:#7a7066;">${closedCount}</div>
          <div class="kpi-sub">未生效归档记录</div>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <h3 style="font-size:15px;font-weight:700;color:#221d19;">电子合同台账</h3>
          <span style="font-size:12px;color:#8c8176;">学员在小程序「我的 → 我的电子合同」或扫码即可签署并查看 PDF 归档</span>
        </div>
        ${contracts.length === 0 ? `
          <div style="text-align:center;padding:42px 16px;color:#8c8176;font-size:13px;">
            暂无电子合同记录。点击右上角「+ 发起电子合同」即可向学员发送在线咨询服务协议。
          </div>
        ` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>合同名称</th>
                  <th>签署学员</th>
                  <th>合同金额</th>
                  <th>签署方式</th>
                  <th>状态</th>
                  <th>发起 / 签署时间</th>
                  <th style="text-align:right;">操作</th>
                </tr>
              </thead>
              <tbody>
                ${contracts.map(c => {
                  const isNative = c.provider !== 'tencent' && !c.flowId;
                  return `
                  <tr>
                    <td>
                      <div style="font-weight:600;color:#221d19;">${escapeHtml(c.flowName || '服务协议')}</div>
                    </td>
                    <td>
                      <div style="font-weight:600;">${escapeHtml(c.clientName || '-')}</div>
                      <div style="font-size:11.5px;color:#8c8176;">${escapeHtml(c.clientPhone || '')}</div>
                    </td>
                    <td>${c.amount ? `¥${Number(c.amount).toLocaleString()}` : '-'}</td>
                    <td><span style="font-size:12px;color:#6e6359;">${isNative ? '小程序手写签（免费）' : (c.createMode === 'pdf' ? '腾讯电子签 · PDF' : '腾讯电子签 · 模板')}</span></td>
                    <td>${statusBadge(c.status)}</td>
                    <td style="font-size:12px;color:#7a7066;">
                      <div>发起：${escapeHtml(c.createdAt || '-')}</div>
                      ${c.signedAt ? `<div style="color:#2e6b29;">签署：${escapeHtml(c.signedAt)}</div>` : ''}
                    </td>
                    <td style="text-align:right;white-space:nowrap;">
                      ${c.status === 'pending' ? `
                        <button type="button" class="btn btn-outline btn-sm js-ct-signurl" data-id="${escapeHtml(c.id)}">${isNative ? '签署码' : '签署链接'}</button>
                        ${!isNative ? `<button type="button" class="btn btn-outline btn-sm js-ct-sync" data-id="${escapeHtml(c.id)}">刷新状态</button>` : ''}
                        <button type="button" class="btn btn-outline btn-sm js-ct-cancel" data-id="${escapeHtml(c.id)}" style="color:#b83227;">作废</button>
                      ` : ''}
                      ${c.status === 'signed' ? `
                        <button type="button" class="btn btn-primary btn-sm js-ct-download" data-id="${escapeHtml(c.id)}">下载已签 PDF</button>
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

    const cfgBtn = document.getElementById('btnEsignCfg');
    if (cfgBtn) cfgBtn.onclick = () => openContractConfigModal(studioCfg, ctx);

    const createBtn = document.getElementById('btnEsignCreate');
    if (createBtn) createBtn.onclick = () => openCreateContractModal(studioCfg, ctx);

    const syncAllBtn = document.getElementById('btnEsignSyncAll');
    if (syncAllBtn) {
      syncAllBtn.onclick = async () => {
        try {
          const r = await API.manageContract(tid, 'sync');
          showToast(`已同步 ${r.syncedCount || 0} 份合同状态`);
          renderContractsView(container, ctx);
        } catch (err) {
          showToast((err && err.message) || '同步失败');
        }
      };
    }

    container.querySelectorAll('.js-ct-sync').forEach(btn => {
      btn.onclick = async () => {
        try {
          await API.manageContract(tid, 'sync', { contractId: btn.dataset.id });
          showToast('合同状态已刷新');
          renderContractsView(container, ctx);
        } catch (err) {
          showToast((err && err.message) || '刷新失败');
        }
      };
    });

    container.querySelectorAll('.js-ct-signurl').forEach(btn => {
      btn.onclick = async () => {
        try {
          const r = await API.manageContract(tid, 'getSignUrl', { contractId: btn.dataset.id });
          const ct = r && r.contract;
          const isNative = ct && ct.provider !== 'tencent' && !ct.flowId;
          if (isNative) {
            const qrImg = (r && r.qrDataUrl) || '';
            const signPath = (ct && ct.signPath) || `/pages/contract/sign?id=${ct.id}`;
            openModal(
              `学员签署码 · ${(ct && ct.clientName) || ''}`,
              `<div style="font-size:13px;color:#3a342e;line-height:1.7;">
                <div style="margin-bottom:10px;">协议：<strong>${escapeHtml((ct && ct.flowName) || '')}</strong>（签署学员：<strong>${escapeHtml((ct && ct.clientName) || '')} / ${escapeHtml((ct && ct.clientPhone) || '')}</strong>）</div>
                ${qrImg ? `
                  <div style="text-align:center;padding:16px;background:#faf7f2;border:1px solid #eadcc8;border-radius:12px;margin-bottom:12px;">
                    <img src="${qrImg}" alt="微信签署码" style="width:200px;height:200px;display:block;margin:0 auto 8px;border-radius:8px;background:#fff;padding:6px;" />
                    <div style="font-size:12px;color:#6e6359;">右键保存图片发给学员，微信扫码直达手写签署页</div>
                  </div>
                ` : `
                  <div style="padding:12px 14px;background:#fff9ef;border:1px solid #eed5ab;border-radius:10px;font-size:12.5px;color:#8a5210;margin-bottom:12px;">
                    暂未生成小程序码（${escapeHtml((r && r.qrError) || '请先部署新版云函数')}）。学员可直接打开小程序进入「我的 → 我的电子合同」点击签署。
                  </div>
                `}
                <div>
                  <div style="font-size:12px;color:#8c8176;margin-bottom:4px;">小程序签署页路径：</div>
                  <input class="form-control" readonly value="${escapeHtml(signPath)}" />
                </div>
              </div>`,
              `<button type="button" class="btn btn-outline btn-sm" id="btnCopyCtUrl">复制小程序路径</button><button type="button" class="btn btn-primary btn-sm" id="btnCloseCtUrl">关闭</button>`
            );
            const cp = document.getElementById('btnCopyCtUrl');
            if (cp) cp.onclick = () => copyText(signPath, '已复制小程序签署路径');
            const cl = document.getElementById('btnCloseCtUrl');
            if (cl) cl.onclick = closeModal;
            return;
          }

          const url = (ct && (ct.signH5Url || ct.signPath)) || '';
          openModal(
            `学员签署链接 · ${(ct && ct.clientName) || ''}`,
            `<div style="font-size:13px;color:#3a342e;line-height:1.7;">
              <div style="margin-bottom:8px;">合同：<strong>${escapeHtml((ct && ct.flowName) || '')}</strong>（仅限 <strong>${escapeHtml((ct && ct.clientName) || '')} / ${escapeHtml((ct && ct.clientPhone) || '')}</strong> 本人签署）</div>
              ${ct && ct.signH5Url ? `<div style="margin-bottom:10px;"><div style="font-size:12px;color:#8c8176;margin-bottom:4px;">微信内打开 / 转发链接：</div><textarea class="form-control" rows="3" readonly>${escapeHtml(ct.signH5Url)}</textarea></div>` : ''}
              ${ct && ct.signPath ? `<div><div style="font-size:12px;color:#8c8176;margin-bottom:4px;">腾讯电子签小程序路径（学员在小程序「我的」中可直接一键跳转）：</div><textarea class="form-control" rows="2" readonly>${escapeHtml(ct.signPath)}</textarea></div>` : ''}
            </div>`,
            `${url ? '<button type="button" class="btn btn-outline btn-sm" id="btnCopyCtUrl">复制签署链接</button>' : ''}<button type="button" class="btn btn-primary btn-sm" id="btnCloseCtUrl">关闭</button>`
          );
          const cp = document.getElementById('btnCopyCtUrl');
          if (cp) cp.onclick = () => copyText(url, '已复制签署链接，可直接发给学员微信');
          const cl = document.getElementById('btnCloseCtUrl');
          if (cl) cl.onclick = closeModal;
        } catch (err) {
          showToast((err && err.message) || '获取签署入口失败');
        }
      };
    });

    container.querySelectorAll('.js-ct-download').forEach(btn => {
      btn.onclick = async () => {
        try {
          const r = await API.manageContract(tid, 'download', { contractId: btn.dataset.id });
          if (r && r.downloadUrl) {
            window.open(r.downloadUrl, '_blank', 'noopener');
            showToast('已打开已签合同 PDF 归档文件');
          }
        } catch (err) {
          showToast((err && err.message) || '获取 PDF 下载链接失败');
        }
      };
    });

    container.querySelectorAll('.js-ct-cancel').forEach(btn => {
      btn.onclick = async () => {
        if (!window.confirm('确认作废该待签署合同？作废后学员将无法继续签署。')) return;
        try {
          await API.manageContract(tid, 'cancel', { contractId: btn.dataset.id });
          showToast('合同已作废');
          renderContractsView(container, ctx);
        } catch (err) {
          showToast((err && err.message) || '作废失败');
        }
      };
    });
  }

  function openContractConfigModal(studioCfg, ctx) {
    const { API, escapeHtml, showToast, openModal, closeModal } = ctx;
    const tid = ctx.getActiveTenantId();
    const curProvider = (studioCfg && studioCfg.signProvider) || 'native';
    openModal(
      '电子合同 · 协议模板与签署模式',
      `
        <div class="form-group">
          <label class="form-label">默认签署模式</label>
          <select id="ctCfgProvider" class="form-control">
            <option value="native" ${curProvider !== 'tencent' ? 'selected' : ''}>小程序手写签名 + PDF 归档（零费用，推荐）</option>
            <option value="tencent" ${curProvider === 'tencent' ? 'selected' : ''}>腾讯电子签（需付费套餐与环境变量）</option>
          </select>
        </div>
        <div id="ctCfgNativeBox" class="${curProvider === 'tencent' ? 'hidden' : ''}">
          <div class="form-group">
            <label class="form-label">默认咨询服务协议正文模板</label>
            <textarea id="ctCfgAgreement" class="form-control" rows="10" style="font-size:12.5px;line-height:1.65;">${escapeHtml(studioCfg.defaultAgreementText || '')}</textarea>
            <div style="font-size:11.5px;color:#8c8176;margin-top:4px;">支持自动替换变量：<code>{{工作室名称}}</code>、<code>{{合同名称}}</code>、<code>{{学员姓名}}</code>、<code>{{学员手机号}}</code>、<code>{{合同金额}}</code>、<code>{{签署日期}}</code></div>
          </div>
        </div>
        <div id="ctCfgTencentBox" class="${curProvider === 'tencent' ? '' : 'hidden'}">
          <div class="form-group">
            <label class="form-label">腾讯电子签模板 ID（TemplateId）</label>
            <input id="ctCfgTpl" class="form-control" value="${escapeHtml(studioCfg.templateId || '')}" placeholder="在腾讯电子签控制台创建合同模板后复制 TemplateId" />
          </div>
          <div class="form-group">
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
              <input type="checkbox" id="ctCfgSms" ${studioCfg.notifySms !== false ? 'checked' : ''} />
              <span>发起合同时自动向学员发送腾讯电子签短信通知</span>
            </label>
          </div>
        </div>
      `,
      '<button type="button" class="btn btn-outline btn-sm" id="ctCfgCancel">取消</button><button type="button" class="btn btn-primary btn-sm" id="ctCfgSave">保存配置</button>'
    );
    const provSel = document.getElementById('ctCfgProvider');
    if (provSel) {
      provSel.onchange = () => {
        const isTx = provSel.value === 'tencent';
        document.getElementById('ctCfgNativeBox').classList.toggle('hidden', isTx);
        document.getElementById('ctCfgTencentBox').classList.toggle('hidden', !isTx);
      };
    }
    document.getElementById('ctCfgCancel').onclick = closeModal;
    document.getElementById('ctCfgSave').onclick = async () => {
      try {
        await API.manageContract(tid, 'saveConfig', {
          signProvider: document.getElementById('ctCfgProvider').value,
          defaultAgreementText: document.getElementById('ctCfgAgreement').value.trim(),
          orgName: studioCfg.orgName || '',
          templateId: document.getElementById('ctCfgTpl').value.trim(),
          notifySms: document.getElementById('ctCfgSms').checked
        });
        closeModal();
        showToast('协议模板与签署模式已保存');
        ctx.renderShell();
      } catch (err) {
        showToast((err && err.message) || '保存失败');
      }
    };
  }

  function openCreateContractModal(studioCfg, ctx, prefill = {}) {
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    const tid = ctx.getActiveTenantId();
    const projects = (state.studioData && state.studioData.projects) || [];
    const orders = (state.studioData && state.studioData.orders) || [];
    const resolveContractAmount = (p) => {
      const phone = String((p && p.phone) || '').trim();
      const validOrders = orders.filter(o => o && o.status !== 'cancelled' && o.status !== 'refunded');
      const matchedOrder = validOrders.find(o => o.projectId && o.projectId === p.id)
        || (phone ? validOrders.find(o => String(o.buyerPhone || '').trim() === phone) : null);
      if (matchedOrder && Number(matchedOrder.totalAmount) > 0) {
        return Number(matchedOrder.totalAmount);
      }
      if (p && p.productId && Number(p.totalPrice) > 0) {
        return Number(p.totalPrice);
      }
      return '';
    };
    const defaultProvider = (studioCfg && studioCfg.signProvider) || 'native';
    const defaultMode = studioCfg.templateId ? 'template' : 'pdf';
    let uploadedPdf = studioCfg.defaultPdfFileId
      ? { fileId: studioCfg.defaultPdfFileId, fileName: studioCfg.defaultPdfName || '默认协议.pdf' }
      : null;

    openModal(
      '发起在线电子合同',
      `
        <div class="form-group">
          <label class="form-label">关联学员（可选，选择后自动带入姓名与手机号）</label>
          <select id="ctPickProj" class="form-control">
            <option value="">-- 手动填写签署学员 --</option>
            ${projects.map(p => `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name || '')}" data-phone="${escapeHtml(p.phone || '')}" data-amount="${resolveContractAmount(p)}" ${prefill.projectId === p.id ? 'selected' : ''}>${escapeHtml(p.name || '未命名')}（${escapeHtml(p.phone || '无手机号')}）</option>`).join('')}
          </select>
        </div>
        <div class="two-col-grid">
          <div class="form-group">
            <label class="form-label">合同名称 *</label>
            <input id="ctFlowName" class="form-control" value="${escapeHtml(prefill.flowName || `${(state.studioData && state.studioData.tenant && state.studioData.tenant.studioName) || '工作室'}咨询服务协议`)}" placeholder="如：高客单陪跑咨询服务协议" />
          </div>
          <div class="form-group">
            <label class="form-label">签署方式</label>
            <select id="ctProvider" class="form-control">
              <option value="native" ${defaultProvider !== 'tencent' ? 'selected' : ''}>小程序手写签 + PDF 归档（免费）</option>
              <option value="tencent" ${defaultProvider === 'tencent' ? 'selected' : ''}>腾讯电子签（付费第三方）</option>
            </select>
          </div>
        </div>
        <div class="two-col-grid">
          <div class="form-group">
            <label class="form-label">签署学员姓名 *</label>
            <input id="ctClientName" class="form-control" value="${escapeHtml(prefill.clientName || '')}" placeholder="学员姓名" />
          </div>
          <div class="form-group">
            <label class="form-label">学员手机号 *</label>
            <input id="ctClientPhone" class="form-control" value="${escapeHtml(prefill.clientPhone || '')}" placeholder="11 位手机号" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">合同金额（元，可选）</label>
          <input id="ctAmount" class="form-control" type="number" min="0" value="${prefill.amount || ''}" placeholder="如：9800" />
        </div>

        <div id="ctNativePanel" class="${defaultProvider === 'tencent' ? 'hidden' : ''}">
          <div class="form-group">
            <label class="form-label">协议正文（可直接微调，发送时自动替换学员与金额变量）</label>
            <textarea id="ctAgreementContent" class="form-control" rows="8" style="font-size:12.5px;line-height:1.65;">${escapeHtml(studioCfg.defaultAgreementText || '')}</textarea>
          </div>
        </div>

        <div id="ctTencentPanel" class="${defaultProvider === 'tencent' ? '' : 'hidden'}">
          <div class="form-group">
            <label class="form-label">腾讯电子签发起方式</label>
            <select id="ctCreateMode" class="form-control">
              <option value="template" ${defaultMode === 'template' ? 'selected' : ''}>按腾讯电子签模板发起</option>
              <option value="pdf" ${defaultMode === 'pdf' ? 'selected' : ''}>上传 PDF 合同原文件发起</option>
            </select>
          </div>
          <div id="ctTplRow" class="form-group ${defaultMode === 'template' ? '' : 'hidden'}">
            <label class="form-label">腾讯电子签模板 ID *</label>
            <input id="ctTplId" class="form-control" value="${escapeHtml(studioCfg.templateId || '')}" placeholder="输入腾讯电子签控制台 TemplateId" />
          </div>
          <div id="ctPdfRow" class="form-group ${defaultMode === 'pdf' ? '' : 'hidden'}">
            <label class="form-label">上传 PDF 合同原文件 *</label>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <input type="file" id="ctPdfInput" accept="application/pdf,.pdf" style="font-size:12.5px;" />
              <span id="ctPdfStatus" style="font-size:12px;color:#6e6359;">${uploadedPdf ? `已就绪：${escapeHtml(uploadedPdf.fileName)}` : '仅支持 PDF 格式'}</span>
            </div>
          </div>
          <div class="form-group">
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
              <input type="checkbox" id="ctNotifySms" ${studioCfg.notifySms !== false ? 'checked' : ''} />
              <span>同步发送腾讯电子签短信提醒学员签署</span>
            </label>
          </div>
        </div>
      `,
      '<button type="button" class="btn btn-outline btn-sm" id="ctCancelBtn">取消</button><button type="button" class="btn btn-primary btn-sm" id="ctSubmitBtn">立即发起电子合同</button>'
    );

    const pickProj = document.getElementById('ctPickProj');
    if (pickProj) {
      pickProj.onchange = () => {
        const opt = pickProj.options[pickProj.selectedIndex];
        if (opt && opt.value) {
          document.getElementById('ctClientName').value = opt.dataset.name || '';
          document.getElementById('ctClientPhone').value = opt.dataset.phone || '';
          const amt = Number(opt.dataset.amount);
          document.getElementById('ctAmount').value = amt > 0 ? amt : '';
        }
      };
    }

    const provSel = document.getElementById('ctProvider');
    if (provSel) {
      provSel.onchange = () => {
        const isTx = provSel.value === 'tencent';
        document.getElementById('ctNativePanel').classList.toggle('hidden', isTx);
        document.getElementById('ctTencentPanel').classList.toggle('hidden', !isTx);
      };
    }

    const modeSel = document.getElementById('ctCreateMode');
    if (modeSel) {
      modeSel.onchange = () => {
        const isPdf = modeSel.value === 'pdf';
        document.getElementById('ctTplRow').classList.toggle('hidden', isPdf);
        document.getElementById('ctPdfRow').classList.toggle('hidden', !isPdf);
      };
    }

    const pdfInput = document.getElementById('ctPdfInput');
    if (pdfInput) {
      pdfInput.onchange = async () => {
        const f = pdfInput.files && pdfInput.files[0];
        if (!f) return;
        const stEl = document.getElementById('ctPdfStatus');
        stEl.textContent = '正在上传 PDF 到云存储...';
        try {
          const up = await API.uploadDeliverableFile(tid, f);
          uploadedPdf = { fileId: up.fileId, fileName: up.fileName || f.name };
          stEl.textContent = `已上传：${uploadedPdf.fileName}`;
        } catch (err) {
          stEl.textContent = `上传失败：${(err && err.message) || ''}`;
          showToast((err && err.message) || 'PDF 上传失败');
        }
      };
    }

    document.getElementById('ctCancelBtn').onclick = closeModal;
    const subBtn = document.getElementById('ctSubmitBtn');
    subBtn.onclick = async () => {
      if (subBtn.disabled) return;
      subBtn.disabled = true;
      const provider = document.getElementById('ctProvider').value;
      subBtn.textContent = provider === 'tencent' ? '正在调用腾讯电子签...' : '正在发起协议...';
      try {
        const createMode = document.getElementById('ctCreateMode').value;
        const res = await API.manageContract(tid, 'create', {
          provider,
          projectId: document.getElementById('ctPickProj').value,
          orderId: prefill.orderId || '',
          flowName: document.getElementById('ctFlowName').value.trim(),
          clientName: document.getElementById('ctClientName').value.trim(),
          clientPhone: document.getElementById('ctClientPhone').value.trim(),
          amount: Number(document.getElementById('ctAmount').value) || 0,
          agreementContent: document.getElementById('ctAgreementContent').value.trim(),
          createMode,
          templateId: document.getElementById('ctTplId').value.trim(),
          pdfFileId: uploadedPdf ? uploadedPdf.fileId : '',
          pdfFileName: uploadedPdf ? uploadedPdf.fileName : '',
          notifySms: document.getElementById('ctNotifySms').checked
        });
        closeModal();
        showToast(provider === 'tencent'
          ? '腾讯电子签合同已发起！'
          : '协议已发起！学员在小程序「我的电子合同」或扫码即可手写签署');
        ctx.renderShell();
        return res;
      } catch (err) {
        showToast((err && err.message) || '发起电子合同失败');
        subBtn.disabled = false;
        subBtn.textContent = '立即发起电子合同';
      }
    };
  }

  function render(view, container, ctx) {
    if (view === 'svc_management') renderServiceManagement(container, ctx);
    else if (view === 'svc_orders') renderOrdersView(container, ctx);
    else if (view === 'svc_contracts') renderContractsView(container, ctx);
    else if (view === 'svc_products') renderProductsView(container, ctx);
    else if (view === 'svc_product_design') renderProductDesigner(container, ctx);
    else if (view === 'svc_library') renderLibraryView(container, ctx);
    else if (view === 'svc_circles') renderCirclesView(container, ctx);
  }

  root.YZService = { render, openProductModal, openCircleModal, enterProductDesigner, openOrderModal, openStageReportModal, openLibraryUploadModal, openCreateContractModal };
})(typeof window !== 'undefined' ? window : this);
