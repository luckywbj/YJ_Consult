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
            <button type="button" class="btn btn-outline btn-sm" id="btnViewHomework">📝 查看作业与待回评价</button>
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

  function openHomeworkOverviewModal(projects, ctx) {
    const { state, escapeHtml, openModal, closeModal } = ctx;
    const rows = [];
    projects.forEach(p => {
      (p.sessions || []).forEach(ses => {
        if ((ses.clientFeedback || ses.clientRating > 0) && !ses.consultantReply) {
          rows.push({ proj: p, kind: '评价待回复', detail: `第 ${ses.sessionNo} 次「${ses.title}」：${ses.clientFeedback || (ses.clientRating + '星评价')}` });
        }
        (ses.actionItems || []).forEach(act => {
          if (!act.done) rows.push({ proj: p, kind: '课后作业未完成', detail: `${ses.title} · ${act.text}` });
        });
      });
    });
    openModal(
      `查看作业与待响应事项 (${rows.length})`,
      rows.length === 0
        ? '<div style="text-align:center;color:#7a6f64;padding:24px;">当前筛选学员全部作业与评价已处理完毕 ✅</div>'
        : `<div style="max-height:380px;overflow-y:auto;">${rows.map(r => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px;border-bottom:1px solid #f0e8dc;">
              <div>
                <div style="font-size:13px;font-weight:700;">${escapeHtml(r.proj.name)} <span class="badge ${r.kind === '评价待回复' ? 'badge-red' : 'badge-progress'}" style="margin-left:6px;">${r.kind}</span></div>
                <div style="font-size:12px;color:#7a6f64;margin-top:3px;">${escapeHtml(r.detail)}</div>
              </div>
              <button type="button" class="btn btn-outline btn-sm js-hw-jump" data-id="${escapeHtml(r.proj.id)}">去处理 ›</button>
            </div>
          `).join('')}</div>`,
      '<button type="button" class="btn btn-outline" id="mCancel">关闭</button>'
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.querySelectorAll('.js-hw-jump').forEach(b => b.addEventListener('click', () => {
      closeModal();
      state.selectedProjectId = b.dataset.id;
      state.cockpitSubTab = 'sessions';
      state.view = 'cockpit';
      ctx.renderShell();
    }));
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
                    <div class="pc-head">
                      <div>
                        <div class="pc-title">${escapeHtml(p.name)}</div>
                        <div class="pc-price">¥${Number(p.price || 0).toLocaleString()}</div>
                      </div>
                      <span class="badge ${p.status === 'online' ? 'badge-done' : 'badge-pending'}">${p.status === 'online' ? '已上架' : '已下架'}</span>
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
                    <div style="display:flex;gap:6px;">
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

  function openProductModal(existing, ctx, forceLeadMagnet) {
    const isEdit = !!existing;
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    openModal(
      isEdit ? `编辑产品 · ${existing.name}` : '新建服务产品',
      `
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">产品名称 *</label><input id="pmName" class="form-control" value="${escapeHtml(isEdit ? existing.name : '')}" placeholder="如：高客单商业操盘全案 / 引流课" /></div>
          <div class="form-group"><label class="form-label">产品分类</label>
            <select id="pmCat" class="form-control">
              ${['引流课', '陪跑全案', '咨询诊断', '训练营'].map(c => `<option value="${c}" ${(isEdit && existing.category === c) ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label class="form-label">售价 (¥)</label><input id="pmPrice" class="form-control" type="number" step="0.1" value="${isEdit ? Number(existing.price || 0) : 9.9}" /></div>
          <div class="form-group"><label class="form-label">原价 / 划线价 (选填)</label><input id="pmOrig" class="form-control" type="number" step="0.1" value="${isEdit ? Number(existing.originalPrice || 0) : ''}" /></div>
          <div class="form-group"><label class="form-label">发售范围</label>
            <select id="pmPublic" class="form-control">
              <option value="true" ${(!isEdit || existing.isPublic) ? 'selected' : ''}>公开发售</option>
              <option value="false" ${(isEdit && !existing.isPublic) ? 'selected' : ''}>私密发售（仅链接或定向邀请）</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">上架状态</label>
            <select id="pmStatus" class="form-control">
              <option value="online" ${(!isEdit || existing.status === 'online') ? 'selected' : ''}>立即上架</option>
              <option value="offline" ${(isEdit && existing.status === 'offline') ? 'selected' : ''}>暂存下架</option>
            </select>
          </div>
        </div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:14px;">
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
            <input type="checkbox" id="pmTrial" ${isEdit && existing.allowTrial ? 'checked' : ''} /> 支持学员免费试看第一节
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
            <input type="checkbox" id="pmLead" ${(forceLeadMagnet || (isEdit && existing.isLeadMagnet)) ? 'checked' : ''} /> 同步加入「获客 → 引流品 → 课程」
          </label>
        </div>
        <div class="form-group"><label class="form-label">产品介绍 / 交付卖点</label><textarea id="pmSum" class="form-control">${escapeHtml(isEdit ? existing.summary || '' : '')}</textarea></div>
      `,
      `<button type="button" class="btn btn-outline" id="mCancel">取消</button><button type="button" class="btn btn-primary" id="mSaveProd">${isEdit ? '保存修改' : '确认创建'}</button>`
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSaveProd').addEventListener('click', async () => {
      try {
        const res = await API.manageProduct(ctx.getActiveTenantId(), 'save', {
          id: isEdit ? existing.id : '',
          name: document.getElementById('pmName').value,
          category: document.getElementById('pmCat').value,
          price: Number(document.getElementById('pmPrice').value) || 0,
          originalPrice: Number(document.getElementById('pmOrig').value) || 0,
          isPublic: document.getElementById('pmPublic').value === 'true',
          status: document.getElementById('pmStatus').value,
          allowTrial: document.getElementById('pmTrial').checked,
          isLeadMagnet: document.getElementById('pmLead').checked,
          summary: document.getElementById('pmSum').value
        });
        if (res && res.product) replaceProductInState(state, res.product);
        closeModal();
        ctx.renderShell();
        showToast(isEdit ? '产品已更新' : '产品创建成功');
      } catch (err) { showToast(err.message); }
    });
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
                      <div style="font-size:11px;color:#9a8f84;">${escapeHtml(nd.type || '图文SOP')} · ${escapeHtml(nd.duration || '30分钟')}</div>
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
              <div class="form-group"><label class="form-label">配套资料 / 模板文件名</label><input id="ndAtt" class="form-control" value="${escapeHtml(curPair.node.attachmentHint || '')}" placeholder="如：高客单报价表.xlsx" /></div>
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
          <div style="font-size:13px;color:#5c5249;margin-bottom:14px;">选择一套臻言标准交付母版追加到当前产品结构中：</div>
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

  function render(view, container, ctx) {
    if (view === 'svc_management') renderServiceManagement(container, ctx);
    else if (view === 'svc_products') renderProductsView(container, ctx);
    else if (view === 'svc_product_design') renderProductDesigner(container, ctx);
    else if (view === 'svc_circles') renderCirclesView(container, ctx);
  }

  root.YZService = { render, openProductModal, openCircleModal, enterProductDesigner };
})(typeof window !== 'undefined' ? window : this);
