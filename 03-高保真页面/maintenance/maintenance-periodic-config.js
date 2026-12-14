/* 周期运维任务配置：跨项目只读汇总页逻辑（对齐站内系统周期运维配置口径）。 */
(function () {
  'use strict';

  const D = window.PeriodicConfigData;
  if (!D) return;

  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const STATE_META = {
    enabled: { label: '启用', cls: 'tag-green' },
    disabled: { label: '停用', cls: 'tag-default' },
    invalid: { label: '失效', cls: 'tag-red' }
  };
  const SYNC_META = {
    normal: { label: '已同步', cls: 'tag-green' },
    delayed: { label: '同步延迟', cls: 'tag-orange' },
    failed: { label: '拉取失败', cls: 'tag-red' },
    none: { label: '无数据', cls: 'tag-default' }
  };

  // 表头与单元格对齐方式严格一致：项目名称等文本列统一左对齐，数量/状态/时间/人员/操作列统一居中。
  const PROJECT_COLUMNS = [
    { key: 'project', title: '项目', width: 160, left: true },
    { key: 'total', title: '配置数', width: 100 },
    { key: 'enabled', title: '启用配置数', width: 112 },
    { key: 'disabled', title: '停用配置数', width: 112 },
    { key: 'invalid', title: '失效配置数', width: 112 },
    { key: 'updatedAt', title: '最近更新时间', width: 172 },
    { key: 'updatedBy', title: '最近更新人', width: 132 },
    { key: 'action', title: '操作', width: 120, last: true }
  ];
  const CONFIG_COLUMNS = [
    { key: 'project', title: '项目', width: 126, left: true },
    { key: 'configPlan', title: '配置与运维计划', width: 226, left: true },
    { key: 'models', title: '适用车型', width: 124, left: true },
    { key: 'rules', title: '周期与日检规则', width: 190, left: true },
    { key: 'exempt', title: '豁免车辆状态', width: 170, left: true },
    { key: 'state', title: '配置状态', width: 118 },
    { key: 'effective', title: '生效时间', width: 158 },
    { key: 'updated', title: '最近更新', width: 158 },
    { key: 'sync', title: '数据同步', width: 162 },
    { key: 'action', title: '操作', width: 82, last: true }
  ];

  let view = 'project';
  let configStateTab = '';
  let projectSort = 'abnormal';
  let activeKpi = '';
  let drilledProject = '';
  let projectSavedFilter = '';
  let currentPage = 1;
  let currentRows = [];
  let pager = null;
  let drawerOpen = false;
  let drawerList = [];
  let drawerIndex = -1;
  let lastFocus = null;

  const cycleName = (id) => {
    const cycle = D.cycles.find((item) => item.id === id);
    return cycle ? cycle.name : id;
  };
  const stateOf = (config) => D.configState(config);
  const invalidInfoOf = (config) => D.configInvalidInfo(config);
  const isPendingEffective = (config) => D.isPendingEffective(config);

  const stateTag = (state) => {
    const meta = STATE_META[state] || STATE_META.disabled;
    return '<span class="tag ' + meta.cls + '">' + meta.label + '</span>';
  };
  const syncTag = (status) => {
    const meta = SYNC_META[status] || SYNC_META.none;
    return '<span class="tag ' + meta.cls + '">' + meta.label + '</span>';
  };

  function init() {
    Common.initLayout({
      basePath: '../',
      sidebarId: 'sidebar',
      activeMenuId: 'maintenance-periodic-config',
      headerId: 'header'
    });
    fillSelects();
    renderSummary();
    renderSyncMeta();
    bindEvents();

    pager = new window.Pagination({
      container: 'pager',
      pageSize: 10,
      pageSizeOptions: [10, 20, 50],
      onPageChange: (page) => {
        currentPage = page;
        renderTable();
      }
    });

    switchView('project', true);
  }

  function fillSelects() {
    $('q-project').innerHTML = '<option value="">全部项目</option>' +
      D.projects.map((project) => '<option value="' + esc(project) + '">' + esc(project) + '</option>').join('');

    $('q-plan').innerHTML = '<option value="">全部计划</option>' +
      D.plans.map((plan) => '<option value="' + esc(plan.id) + '">' + esc(plan.name) + '</option>').join('');

    const models = [];
    D.plans.forEach((plan) => {
      plan.models.forEach((model) => {
        if (!models.includes(model)) models.push(model);
      });
    });
    $('q-model').innerHTML = '<option value="">全部车型</option>' +
      models.map((model) => '<option value="' + esc(model) + '">' + esc(model) + '</option>').join('');
  }

  function projectSync(configs) {
    const list = configs.filter(Boolean);
    if (!list.length) return { status: 'none', at: '' };
    const failed = list.find((config) => config.syncStatus === 'failed');
    const delayed = list.find((config) => config.syncStatus === 'delayed');
    const target = failed || delayed || list.slice().sort((a, b) => (a.syncAt < b.syncAt ? 1 : -1))[0];
    return { status: target.syncStatus || 'normal', at: target.syncAt || '' };
  }

  function collectStats() {
    const stats = {
      projects: D.projects.length,
      fullEnabledProjects: 0,
      unenabledProjects: 0,
      noPlanProjects: 0,
      totalConfigs: 0,
      enabled: 0,
      pendingEffective: 0,
      disabled: 0,
      invalid: 0,
      failedProjects: [],
      delayedProjects: []
    };

    D.projects.forEach((project) => {
      const plans = D.applicablePlans(project);
      if (!plans.length) {
        stats.noPlanProjects += 1;
        return;
      }
      const configs = plans.map((plan) => D.configFor(project, plan.id)).filter(Boolean);
      let enabledCount = 0;
      configs.forEach((config) => {
        stats.totalConfigs += 1;
        const state = stateOf(config);
        if (state === 'invalid') stats.invalid += 1;
        else if (state === 'disabled') stats.disabled += 1;
        else {
          stats.enabled += 1;
          enabledCount += 1;
          if (isPendingEffective(config)) stats.pendingEffective += 1;
        }
      });
      if (enabledCount === plans.length) stats.fullEnabledProjects += 1;
      else stats.unenabledProjects += 1;

      const sync = projectSync(configs);
      if (sync.status === 'failed') stats.failedProjects.push(project);
      else if (sync.status === 'delayed') stats.delayedProjects.push(project);
    });

    stats.abnormalSyncProjects = stats.failedProjects.length + stats.delayedProjects.length;
    stats.enableRate = stats.totalConfigs ? Math.round((stats.enabled / stats.totalConfigs) * 100) : 0;
    return stats;
  }

  function renderSummary() {
    const stats = collectStats();
    const projectSubParts = ['全启用 ' + stats.fullEnabledProjects];
    if (stats.unenabledProjects) projectSubParts.push('含未启用 ' + stats.unenabledProjects);
    if (stats.noPlanProjects) projectSubParts.push('无计划 ' + stats.noPlanProjects);

    const enabledSub = stats.pendingEffective
      ? '共 ' + stats.totalConfigs + ' 项配置 · 含待生效 ' + stats.pendingEffective
      : '共 ' + stats.totalConfigs + ' 项配置';

    const syncSub = stats.abnormalSyncProjects
      ? ['失败 ' + stats.failedProjects.length, '延迟 ' + stats.delayedProjects.length].join(' · ')
      : '全部项目同步正常';

    const syncCls = stats.failedProjects.length ? 'is-red' : stats.delayedProjects.length ? 'is-orange' : '';

    const cards = [
      {
        key: 'projects',
        label: '纳管项目',
        value: stats.projects,
        sub: projectSubParts.join(' · '),
        cls: ''
      },
      {
        key: 'enabled',
        label: '启用配置',
        value: stats.enabled,
        ratio: stats.totalConfigs ? stats.enableRate + '%' : '',
        sub: enabledSub,
        cls: 'is-green'
      },
      {
        key: 'disabled',
        label: '停用配置',
        value: stats.disabled,
        sub: stats.disabled ? '暂停生成新任务' : '暂无停用配置',
        cls: 'is-gray'
      },
      {
        key: 'invalid',
        label: '失效配置',
        value: stats.invalid,
        alert: stats.invalid > 0,
        sub: stats.invalid ? '关联计划停用或已删除' : '暂无失效配置',
        cls: 'is-red'
      },
      {
        key: 'syncAbnormal',
        label: '同步异常项目',
        value: stats.abnormalSyncProjects,
        alert: stats.abnormalSyncProjects > 0,
        sub: syncSub,
        cls: syncCls
      }
    ];

    $('summaryCards').innerHTML = cards.map((card) => {
      const active = activeKpi === card.key;
      return '<button type="button" class="pc-summary-card ' + card.cls + (active ? ' is-active' : '') + '"' +
        ' data-kpi="' + card.key + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
        '<span class="pc-summary-top">' +
          '<span class="pc-summary-label">' + esc(card.label) + '</span>' +
          '<span class="pc-summary-arrow" aria-hidden="true">→</span>' +
        '</span>' +
        '<span class="pc-summary-numline">' +
          '<span class="pc-summary-value' + (card.alert ? ' has-alert' : '') + '">' + card.value + '</span>' +
          (card.ratio ? '<span class="pc-summary-ratio">' + esc(card.ratio) + '</span>' : '') +
        '</span>' +
        '<span class="pc-summary-sub" title="' + esc(card.sub) + '">' + esc(card.sub) + '</span>' +
      '</button>';
    }).join('');
  }

  function renderSyncMeta() {
    const stats = collectStats();
    const dotCls = stats.failedProjects.length ? 'is-error' : stats.delayedProjects.length ? 'is-warning' : '';
    const source = (D.sync && D.sync.source) || '站内系统';
    const at = (D.sync && D.sync.at) || '—';
    $('syncSourceMeta').innerHTML =
      '<span class="pc-sync-dot ' + dotCls + '" aria-hidden="true"></span>' +
      '<span>来源：' + esc(source) + ' · 最近同步 ' + esc(at) + '</span>';
  }

  function bindEvents() {
    $('summaryCards').addEventListener('click', (event) => {
      const card = event.target.closest('button[data-kpi]');
      if (!card) return;
      handleKpiClick(card.dataset.kpi);
    });

    $('viewTabs').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-view]');
      if (!button || button.dataset.view === view) return;
      const nextView = button.dataset.view;
      if (nextView === 'project' && drilledProject) {
        // 从单项目下钻切回总览时恢复总览原有项目条件，避免其余项目“消失”。
        $('q-project').value = projectSavedFilter;
        drilledProject = '';
      }
      switchView(nextView);
    });

    $('stateSegments').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-state]');
      if (!button) return;
      configStateTab = button.dataset.state || '';
      activeKpi = configStateTab ? configStateTab : '';
      currentPage = 1;
      if (pager) pager.setPage(1);
      renderSummary();
      renderTable();
    });

    $('queryForm').addEventListener('submit', (event) => {
      event.preventDefault();
      activeKpi = '';
      if (view === 'config' && drilledProject && $('q-project').value !== drilledProject) {
        drilledProject = '';
      }
      applyFilters();
    });

    $('resetQuery').addEventListener('click', () => {
      resetAllFilters();
    });

    $('q-project-sort').addEventListener('change', (event) => {
      projectSort = event.target.value || 'abnormal';
      currentPage = 1;
      if (pager) pager.setPage(1);
      renderTable();
    });

    $('activeFilterChip').addEventListener('click', (event) => {
      if (event.target.closest('[data-clear-drill]')) {
        drilledProject = '';
        $('q-project').value = '';
        activeKpi = configStateTab || '';
        currentPage = 1;
        if (pager) pager.setPage(1);
        renderSummary();
        renderTable();
      }
    });

    $('tableBody').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const row = currentRows[Number(button.dataset.row)];
      if (!row) return;
      if (button.dataset.action === 'detail') {
        openDrawerFromList(currentRows, Number(button.dataset.row));
      }
      if (button.dataset.action === 'goto') {
        drillToProjectConfigs(row.project);
      }
    });

    $('drawerClose').addEventListener('click', closeDrawer);
    $('drawerCloseFooter').addEventListener('click', closeDrawer);
    $('drawerPrev').addEventListener('click', () => stepDrawer(-1));
    $('drawerNext').addEventListener('click', () => stepDrawer(1));
    $('detailDrawer').addEventListener('click', (event) => {
      if (event.target === $('detailDrawer')) closeDrawer();
    });
    document.addEventListener('keydown', (event) => {
      if (!drawerOpen) return;
      if (event.key === 'Escape') closeDrawer();
    });
  }

  function clearConfigOnlyInputs() {
    $('q-plan').value = '';
    $('q-model').value = '';
    $('q-start').value = '';
    $('q-end').value = '';
    configStateTab = '';
  }

  function resetAllFilters() {
    $('queryForm').reset();
    $('filterError').textContent = '';
    configStateTab = '';
    activeKpi = '';
    drilledProject = '';
    projectSavedFilter = '';
    currentPage = 1;
    if (pager) pager.setPage(1);
    renderSummary();
    renderTable();
  }

  function handleKpiClick(key, forceActivate) {
    const toggleOff = !forceActivate && activeKpi === key;
    $('filterError').textContent = '';

    if (toggleOff || key === 'projects') {
      $('queryForm').reset();
      configStateTab = '';
      drilledProject = '';
      projectSavedFilter = '';
      activeKpi = toggleOff ? '' : (key === 'projects' ? 'projects' : '');
      switchView('project');
      return;
    }

    if (key === 'enabled' || key === 'disabled' || key === 'invalid') {
      $('queryForm').reset();
      drilledProject = '';
      projectSavedFilter = '';
      configStateTab = key;
      activeKpi = key;
      switchView('config');
      return;
    }

    if (key === 'syncAbnormal') {
      $('queryForm').reset();
      configStateTab = '';
      drilledProject = '';
      projectSavedFilter = '';
      $('q-sync').value = 'abnormal';
      activeKpi = 'syncAbnormal';
      switchView(view === 'config' && !forceActivate ? 'config' : 'project');
    }
  }

  function drillToProjectConfigs(project) {
    projectSavedFilter = $('q-project').value;
    // 下钻到单项目配置明细时，清空明细侧历史筛选，避免旧条件产生误导空表。
    clearConfigOnlyInputs();
    $('q-sync').value = '';
    $('q-keyword').value = '';
    $('q-project').value = project;
    $('filterError').textContent = '';
    drilledProject = project;
    activeKpi = '';
    switchView('config');
  }

  function switchView(next, initial) {
    view = next;
    const page = $('pageContent');
    page.classList.toggle('pc-view-project', view === 'project');
    page.classList.toggle('pc-view-config', view === 'config');
    $('viewTabs').querySelectorAll('button[data-view]').forEach((button) => {
      button.setAttribute('aria-selected', button.dataset.view === view ? 'true' : 'false');
    });
    $('q-keyword').placeholder = view === 'project'
      ? '项目 / 计划 / 配置名称'
      : '项目 / 配置 / 计划 / 车型';

    currentPage = 1;
    if (pager) pager.setPage(1);
    if (!initial) {
      $('filterError').textContent = '';
    }
    renderSummary();
    renderTable();
  }

  function validateRange() {
    if (view !== 'config') return true;
    const start = $('q-start').value;
    const end = $('q-end').value;
    if (start && end && start > end) {
      $('filterError').textContent = '更新时间开始日期不能晚于结束日期，请调整后重新查询。';
      return false;
    }
    $('filterError').textContent = '';
    return true;
  }

  function applyFilters() {
    if (!validateRange()) return;
    currentPage = 1;
    if (pager) pager.setPage(1);
    renderSummary();
    renderTable();
  }

  function keywordValue() {
    return $('q-keyword').value.trim().toLowerCase();
  }

  function matchSyncFilter(status, filter) {
    if (!filter) return true;
    if (filter === 'abnormal') return status === 'failed' || status === 'delayed';
    return status === filter;
  }

  function buildProjectRow(project) {
    const plans = D.applicablePlans(project);
    const entries = plans.map((plan) => {
      const config = D.configFor(project, plan.id);
      const state = config ? stateOf(config) : 'disabled';
      return { project, plan, config, state };
    });
    const configs = entries.map((entry) => entry.config).filter(Boolean);
    const counts = { enabled: 0, disabled: 0, invalid: 0 };
    entries.forEach((entry) => {
      if (entry.config) counts[entry.state] = (counts[entry.state] || 0) + 1;
    });
    const sync = projectSync(configs);
    const latest = configs.slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0] || null;
    return { project, plans, entries, configs, counts, sync, latest };
  }

  function projectPriority(row) {
    if (row.sync.status === 'failed') return 0;
    if (row.sync.status === 'delayed') return 1;
    if (row.counts.invalid > 0) return 2;
    if (row.counts.disabled > 0) return 3;
    if (row.plans.length > 0) return 4;
    return 5;
  }

  function projectRows() {
    const projectFilter = $('q-project').value;
    const healthFilter = $('q-project-health').value;
    const syncFilter = $('q-sync').value;
    const keyword = keywordValue();
    const rows = [];

    D.projects.forEach((project) => {
      if (projectFilter && project !== projectFilter) return;
      const row = buildProjectRow(project);

      if (healthFilter === 'all-enabled' && !(row.plans.length > 0 && row.counts.enabled === row.plans.length)) return;
      if (healthFilter === 'has-unenabled' && !(row.counts.disabled > 0 || row.counts.invalid > 0)) return;
      if (healthFilter === 'has-disabled' && !(row.counts.disabled > 0)) return;
      if (healthFilter === 'has-invalid' && !(row.counts.invalid > 0)) return;
      if (healthFilter === 'no-plan' && row.plans.length !== 0) return;

      if (!matchSyncFilter(row.sync.status, syncFilter)) return;

      if (keyword) {
        const haystack = [project]
          .concat(row.plans.map((plan) => plan.name))
          .concat(row.configs.map((config) => config.configName))
          .join(' ').toLowerCase();
        if (!haystack.includes(keyword)) return;
      }
      rows.push(row);
    });

    rows.sort((a, b) => {
      if (projectSort === 'name') return a.project.localeCompare(b.project, 'zh-CN');
      if (projectSort === 'updated') {
        const ta = a.latest ? a.latest.updatedAt : '';
        const tb = b.latest ? b.latest.updatedAt : '';
        return ta < tb ? 1 : ta > tb ? -1 : a.project.localeCompare(b.project, 'zh-CN');
      }
      // 默认异常优先：拉取失败 -> 同步延迟 -> 含失效 -> 含停用 -> 全部启用 -> 无计划
      const pa = projectPriority(a);
      const pb = projectPriority(b);
      if (pa !== pb) return pa - pb;
      if (a.counts.invalid !== b.counts.invalid) return b.counts.invalid - a.counts.invalid;
      if (a.counts.disabled !== b.counts.disabled) return b.counts.disabled - a.counts.disabled;
      const ta = a.latest ? a.latest.updatedAt : '';
      const tb = b.latest ? b.latest.updatedAt : '';
      return ta < tb ? 1 : ta > tb ? -1 : a.project.localeCompare(b.project, 'zh-CN');
    });

    return rows;
  }

  function scopedConfigRows() {
    const projectFilter = $('q-project').value;
    const planFilter = $('q-plan').value;
    const modelFilter = $('q-model').value;
    const syncFilter = $('q-sync').value;
    const start = $('q-start').value;
    const end = $('q-end').value;
    const keyword = keywordValue();
    const rows = [];

    D.projects.forEach((project) => {
      if (projectFilter && project !== projectFilter) return;
      D.applicablePlans(project).forEach((plan) => {
        if (planFilter && plan.id !== planFilter) return;
        if (modelFilter && !plan.models.includes(modelFilter)) return;
        const config = D.configFor(project, plan.id);
        if (!config) return;
        if (!matchSyncFilter(config.syncStatus || 'normal', syncFilter)) return;
        if (start || end) {
          const day = (config.updatedAt || '').slice(0, 10);
          if (start && day < start) return;
          if (end && day > end) return;
        }
        if (keyword) {
          const haystack = [project, plan.name, config.configName]
            .concat(plan.models).join(' ').toLowerCase();
          if (!haystack.includes(keyword)) return;
        }
        rows.push({ project, plan, config, state: stateOf(config) });
      });
    });

    return rows;
  }

  function renderStateSegments(scopedRows) {
    const counts = { all: scopedRows.length, enabled: 0, disabled: 0, invalid: 0 };
    scopedRows.forEach((row) => {
      counts[row.state] = (counts[row.state] || 0) + 1;
    });
    const items = [
      { key: '', label: '全部配置', count: counts.all, dot: '' },
      { key: 'enabled', label: '启用', count: counts.enabled, dot: 'is-enabled' },
      { key: 'disabled', label: '停用', count: counts.disabled, dot: 'is-disabled' },
      { key: 'invalid', label: '失效', count: counts.invalid, dot: 'is-invalid' }
    ];
    $('stateSegments').innerHTML = items.map((item) => {
      const active = configStateTab === item.key;
      const alertCls = item.key === 'invalid' && item.count > 0 ? ' has-alert' : '';
      return '<button type="button" role="tab" class="pc-seg-btn' + (active ? ' is-active' : '') + '"' +
        ' data-state="' + item.key + '" aria-selected="' + (active ? 'true' : 'false') + '">' +
        (item.dot ? '<span class="pc-seg-dot ' + item.dot + '" aria-hidden="true"></span>' : '') +
        '<span>' + item.label + '</span>' +
        '<span class="pc-seg-count' + alertCls + '">' + item.count + '</span>' +
      '</button>';
    }).join('');
  }

  function renderActiveFilterChip() {
    const chip = $('activeFilterChip');
    if (view === 'config' && drilledProject && $('q-project').value === drilledProject) {
      chip.hidden = false;
      chip.innerHTML = '<span>当前查看项目：' + esc(drilledProject) + '</span>' +
        '<button type="button" class="pc-active-filter-clear" data-clear-drill>查看全部项目</button>';
      return;
    }
    chip.hidden = true;
    chip.innerHTML = '';
  }

  function renderTable() {
    const columns = view === 'project' ? PROJECT_COLUMNS : CONFIG_COLUMNS;
    let rows;
    if (view === 'project') {
      rows = projectRows();
    } else {
      const scoped = scopedConfigRows();
      renderStateSegments(scoped);
      rows = configStateTab ? scoped.filter((row) => row.state === configStateTab) : scoped;
    }
    currentRows = rows;
    renderActiveFilterChip();

    $('tableCols').innerHTML = columns.map((column) =>
      '<col style="width:' + column.width + 'px">'
    ).join('');
    $('tableHead').innerHTML = columns.map((column) =>
      '<th scope="col"' + (column.left ? ' class="pc-th-left"' : '') + '>' + column.title + '</th>'
    ).join('');

    const total = rows.length;
    if (pager) pager.setTotal(total);
    if (pager) currentPage = pager.getCurrentPage();
    const pageSize = pager ? pager.getPageSize() : 10;
    const start = (currentPage - 1) * pageSize;

    const noSourceData = !D.projects.length || !D.configs.length;
    if (!total) {
      const emptyTitle = noSourceData ? '暂无站内系统同步数据' : '暂无符合条件的配置';
      $('tableBody').innerHTML =
        '<tr class="pc-empty-row"><td colspan="' + columns.length + '">' +
          '<div class="pc-empty"><strong>' + emptyTitle + '</strong></div>' +
        '</td></tr>';
    } else {
      $('tableBody').innerHTML = rows.slice(start, start + pageSize).map((row, index) => {
        const absolute = start + index;
        return view === 'project' ? projectRowHtml(row, absolute) : configRowHtml(row, absolute);
      }).join('');
    }

    $('tableCount').textContent = view === 'project'
      ? '项目总览 · 共 ' + total + ' 个项目'
      : '配置明细 · 共 ' + total + ' 条';
    $('pageCount').textContent = '共 ' + total + ' 条';

    const wrapper = $('tableWrap');
    wrapper.dataset.fixedMinWidth = view === 'project' ? '1020px' : '1514px';
    if (window.FixedTable) window.FixedTable.refresh(wrapper);
  }

  function renderCountCell(value, toneCls) {
    if (value == null) return '<span class="pc-muted-dash">—</span>';
    const cls = value > 0 ? (toneCls ? ' ' + toneCls : '') : ' is-zero';
    return '<span class="pc-num' + cls + '">' + value + '</span>';
  }

  function projectRowHtml(row, index) {
    const hasConfigs = row.configs.length > 0;
    const latest = row.latest;
    const totalCount = row.configs.length;
    const updatedAt = latest && latest.updatedAt
      ? '<span class="pc-time">' + esc(latest.updatedAt) + '</span>'
      : '<span class="pc-muted-dash">—</span>';
    const updatedBy = latest && latest.updatedBy
      ? esc(latest.updatedBy)
      : '<span class="pc-muted-dash">—</span>';

    return '<tr>' +
      '<td class="pc-cell-left" title="' + esc(row.project) + '"><span class="pc-cell-title">' + esc(row.project) + '</span></td>' +
      '<td>' + renderCountCell(hasConfigs ? totalCount : null, '') + '</td>' +
      '<td>' + renderCountCell(hasConfigs ? row.counts.enabled : null, 'is-enabled') + '</td>' +
      '<td>' + renderCountCell(hasConfigs ? row.counts.disabled : null, 'is-disabled') + '</td>' +
      '<td>' + renderCountCell(hasConfigs ? row.counts.invalid : null, 'is-invalid') + '</td>' +
      '<td>' + updatedAt + '</td>' +
      '<td title="' + esc(latest && latest.updatedBy ? latest.updatedBy : '') + '">' + updatedBy + '</td>' +
      '<td>' + (hasConfigs
        ? '<button type="button" class="btn-link pc-link" data-action="goto" data-row="' + index + '">查看配置</button>'
        : '<span class="pc-muted-dash">—</span>') + '</td>' +
    '</tr>';
  }

  function formatRuleSummary(config) {
    const cycles = config.cycles || [];
    if (!cycles.length) return { main: '—', sub: '', missing: false };
    let missingLeads = 0;
    const parts = cycles.map((id) => {
      const name = cycleName(id);
      const rule = D.rules[id];
      if (!rule) return name;
      if (rule.fixed) return id === 'day' ? name + '(当天)' : name + '(0天)';
      const lead = config.leadTimes ? config.leadTimes[id] : '';
      if (lead === '' || lead == null) {
        missingLeads += 1;
        return name + '(未设置)';
      }
      return name + '(' + lead + '天)';
    });
    const noWorkShort = D.noWorkShortText(config);
    let sub = '';
    if (missingLeads) {
      sub = '提前量未设置 ' + missingLeads + ' 项';
    } else if (noWorkShort) {
      sub = noWorkShort;
    } else {
      sub = '共 ' + cycles.length + ' 个周期';
    }
    return { main: parts.join(' / '), sub, missing: missingLeads > 0 };
  }

  function formatExemptSummary(config) {
    const asset = config.asset || [];
    const service = config.service || [];
    if (!asset.length && !service.length) {
      return { main: '不豁免', sub: '全部车辆状态均生成', tip: '车辆资产状态、车辆保障状态均不豁免' };
    }
    const assetText = asset.length ? '资产：' + asset.join('、') : '资产：不豁免';
    const serviceText = service.length ? '保障：' + service.join('、') : '保障：不豁免';
    if (asset.length && service.length) {
      return { main: assetText, sub: serviceText, tip: assetText + '；' + serviceText };
    }
    if (asset.length) {
      return { main: assetText, sub: '保障：不豁免', tip: assetText + '；保障：不豁免' };
    }
    return { main: serviceText, sub: '资产：不豁免', tip: '资产：不豁免；' + serviceText };
  }

  function configRowHtml(row, index) {
    const { project, plan, config, state } = row;
    const planMeta = D.planStatusMeta(plan, config);
    const invalidInfo = invalidInfoOf(config);
    const pending = isPendingEffective(config);
    const ruleSummary = formatRuleSummary(config);
    const exemptSummary = formatExemptSummary(config);
    const effectiveMain = state === 'enabled' ? (config.effectiveAt || '—') : '—';
    const effectiveSub = state === 'enabled' && pending
      ? '<span class="pc-cell-sub is-pending-sub" title="截至最近同步时间尚未到达生效时刻">未到生效时间</span>'
      : state === 'invalid' && invalidInfo && invalidInfo.at
        ? '<span class="pc-cell-sub">失效 ' + esc(invalidInfo.at) + '</span>'
        : '';

    const configTitle = config.configName || (plan.name + '任务配置');
    const planSubCls = planMeta.abnormal ? 'pc-cell-sub is-danger-sub' : 'pc-cell-sub';

    return '<tr>' +
      '<td class="pc-cell-left" title="' + esc(project) + '"><span class="pc-cell-title">' + esc(project) + '</span></td>' +
      '<td class="pc-cell-left" title="' + esc(configTitle + '（' + plan.name + ' · ' + planMeta.label + '）') + '">' +
        '<span class="pc-cell-title">' + esc(configTitle) + '</span>' +
        '<span class="' + planSubCls + '">' + esc(plan.name) + ' · ' + esc(planMeta.label) + '</span>' +
      '</td>' +
      '<td class="pc-cell-left" title="' + esc(plan.models.join('、')) + '">' + esc(plan.models.join('、')) + '</td>' +
      '<td class="pc-cell-left" title="' + esc(ruleSummary.main + (ruleSummary.sub ? '；' + ruleSummary.sub : '')) + '">' +
        '<span class="pc-cell-title">' + esc(ruleSummary.main) + '</span>' +
        (ruleSummary.sub ? '<span class="pc-cell-sub">' + (ruleSummary.missing ? '<span class="is-missing">' + esc(ruleSummary.sub) + '</span>' : esc(ruleSummary.sub)) + '</span>' : '') +
      '</td>' +
      '<td class="pc-cell-left" title="' + esc(exemptSummary.tip) + '">' +
        '<span class="pc-cell-title">' + esc(exemptSummary.main) + '</span>' +
        '<span class="pc-cell-sub">' + esc(exemptSummary.sub) + '</span>' +
      '</td>' +
      '<td>' + stateTag(state) +
        (state === 'invalid' && invalidInfo ? '<span class="pc-cell-sub is-danger-sub">' + esc(invalidInfo.type) + '</span>' : '') +
      '</td>' +
      '<td><span class="pc-cell-title">' + esc(effectiveMain) + '</span>' + effectiveSub + '</td>' +
      '<td><span class="pc-cell-title">' + esc(config.updatedAt || '—') + '</span><span class="pc-cell-sub">' + esc(config.updatedBy || '—') + '</span></td>' +
      '<td><span class="pc-sync-cell">' + syncTag(config.syncStatus) +
        (config.syncAt ? '<span class="pc-cell-sub">' + esc(config.syncAt) + '</span>' : '') +
      '</span></td>' +
      '<td><button type="button" class="btn-link pc-link" data-action="detail" data-row="' + index + '">详情</button></td>' +
    '</tr>';
  }

  function infoItem(label, value, full) {
    return '<div class="pc-info-item' + (full ? ' full' : '') + '">' +
      '<span class="pc-info-label">' + label + '</span>' +
      '<span class="pc-info-value">' + (value || '—') + '</span>' +
    '</div>';
  }

  function exemptGroup(label, options, selected) {
    const chosen = selected || [];
    return '<div class="pc-exempt-group">' +
      '<div class="pc-exempt-title">' + label + '（' + (chosen.length ? '豁免 ' + chosen.length + ' 项' : '不豁免') + '）</div>' +
      '<div class="pc-exempt-options">' + options.map((item) =>
        '<span class="pc-exempt-chip' + (chosen.includes(item) ? ' is-on' : '') + '">' + esc(item) + '</span>'
      ).join('') + '</div>' +
    '</div>';
  }

  function ruleTableHtml(config) {
    const rows = (config.cycles || []).map((id) => {
      const cycle = D.cycles.find((item) => item.id === id);
      const rule = D.rules[id];
      if (!cycle || !rule) return '';
      let leadText;
      let generationText;
      if (rule.fixed) {
        leadText = esc(rule.fixedLeadLabel || (id === 'day' ? '当天00:00生成' : '0天（固定）'));
        generationText = esc(rule.generation);
      } else {
        const lead = config.leadTimes ? config.leadTimes[id] : '';
        if (lead === '' || lead == null) {
          leadText = '<span class="is-missing">未设置</span>';
          generationText = '<span class="is-missing">截止前 — 天00:00生成</span>';
        } else {
          leadText = esc(lead + ' 天');
          generationText = esc(rule.generation.replace('{n}', lead));
        }
      }
      return '<tr>' +
        '<td>' + esc(cycle.name) + '<span class="pc-cycle-type">' + esc(cycle.type) + '</span></td>' +
        '<td>' + esc(rule.period) + '<span class="pc-cycle-deadline">' + esc(rule.deadline) + '截止</span></td>' +
        '<td>' + leadText + '</td>' +
        '<td>' + esc(rule.range || '—') + '</td>' +
        '<td>' + generationText + '</td>' +
      '</tr>';
    }).join('');
    return '<table class="pc-rule-table"><thead><tr>' +
      '<th scope="col">检查周期</th>' +
      '<th scope="col">周期与截止时间</th>' +
      '<th scope="col">任务提前量</th>' +
      '<th scope="col">可选范围</th>' +
      '<th scope="col">任务生成时间</th>' +
    '</tr></thead><tbody>' + rows + '</tbody></table>' +
    '<p class="pc-rule-note">1 天表示到期当天 00:00 生成；日、两日为固定规则。</p>';
  }

  function sourceSection(config) {
    const items = [
      infoItem('来源系统', esc(config.sourceSystem || D.sync.source)),
      infoItem('同步状态', syncTag(config.syncStatus)),
      infoItem('最近同步时间', esc(config.syncAt || '—'))
    ].join('');
    let warning = '';
    if (config.syncStatus === 'failed') {
      warning = '<div class="pc-warning is-danger"><span class="pc-warning-icon" aria-hidden="true">!</span>' +
        '<span>最近一次拉取失败，当前展示的是 ' + esc(config.syncAt || '最近一次成功同步') +
        ' 的数据，请前往站内系统核查对应项目的接口或网络状态。</span></div>';
    } else if (config.syncStatus === 'delayed') {
      warning = '<div class="pc-warning"><span class="pc-warning-icon" aria-hidden="true">!</span>' +
        '<span>该项目数据同步存在延迟，当前展示的是 ' + esc(config.syncAt || '历史同步时刻') +
        ' 的快照，最新变更请以站内系统为准。</span></div>';
    }
    return '<div class="pc-info-grid">' + items + '</div>' + warning;
  }

  function openDrawerFromList(list, index) {
    if (!list || !list[index]) return;
    if (!drawerOpen) lastFocus = document.activeElement;
    drawerList = list.slice();
    drawerIndex = index;
    renderDrawer(drawerList[drawerIndex]);

    $('detailDrawer').classList.add('open');
    $('detailDrawer').setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    drawerOpen = true;
    $('drawerClose').focus();
  }

  function stepDrawer(delta) {
    if (!drawerOpen || !drawerList.length) return;
    const next = drawerIndex + delta;
    if (next < 0 || next >= drawerList.length) return;
    drawerIndex = next;
    renderDrawer(drawerList[drawerIndex]);
    $('drawerBody').scrollTop = 0;
  }

  function renderDrawer(row) {
    const config = row.config;
    const plan = row.plan;
    const state = stateOf(config);
    const invalidInfo = invalidInfoOf(config);
    const planMeta = D.planStatusMeta(plan, config);
    const pending = isPendingEffective(config);

    $('drawerTitle').innerHTML = esc(config.configName) + stateTag(state);
    $('drawerSub').innerHTML = esc(row.project) + ' · ' + esc(plan.name);

    let body = '';
    if (state === 'invalid' && invalidInfo) {
      body += '<div class="pc-warning is-top is-danger" role="status">' +
        '<span class="pc-warning-icon" aria-hidden="true">!</span>' +
        '<span><strong>配置已失效</strong>（' + esc(invalidInfo.type) +
        (invalidInfo.at ? ' · ' + esc(invalidInfo.at) : '') + '）：' + esc(invalidInfo.reason) + '</span>' +
      '</div>';
    }

    const effectiveValue = state === 'enabled'
      ? (config.effectiveAt ? esc(config.effectiveAt) + (pending ? '<span class="pc-pending-pill">未到生效时间</span>' : '') : '—')
      : '—';

    let basicItems = '' +
      infoItem('项目', esc(config.project)) +
      infoItem('运维计划', esc(config.planName) + '（' + esc(planMeta.label) + '）') +
      infoItem('适用车型', esc((config.models || []).join('、'))) +
      infoItem('配置状态', stateTag(state));

    if (state === 'invalid' && invalidInfo) {
      basicItems += infoItem('失效类型', esc(invalidInfo.type)) +
        infoItem('失效时间', esc(invalidInfo.at || '—'));
    } else {
      basicItems += infoItem('生效时间', effectiveValue);
    }

    basicItems +=
      infoItem('日例保生成规则', esc(D.noWorkText(config)), state !== 'invalid') +
      infoItem('创建人', esc(config.createdBy || '—')) +
      infoItem('创建时间', esc(config.createdAt || '—')) +
      infoItem('更新人', esc(config.updatedBy || '—')) +
      infoItem('更新时间', esc(config.updatedAt || '—')) +
      infoItem('备注', esc(config.notes) || '—', true);

    body += '<section class="pc-drawer-section"><h4>基本信息</h4><div class="pc-info-grid">' + basicItems + '</div></section>';

    body += '<section class="pc-drawer-section"><h4>任务生成规则</h4>' + ruleTableHtml(config) + '</section>';

    body += '<section class="pc-drawer-section"><h4>豁免车辆状态</h4>' +
      '<div class="pc-exempt-groups">' +
        exemptGroup('车辆资产状态', D.assetExempt, config.asset) +
        exemptGroup('车辆保障状态', D.serviceExempt, config.service) +
      '</div></section>';

    body += '<section class="pc-drawer-section"><h4>数据来源与同步</h4>' + sourceSection(config) + '</section>';

    $('drawerBody').innerHTML = body;

    const nav = $('drawerNav');
    if (drawerList.length > 1) {
      nav.hidden = false;
      $('drawerPos').textContent = (drawerIndex + 1) + ' / ' + drawerList.length;
      $('drawerPrev').disabled = drawerIndex <= 0;
      $('drawerNext').disabled = drawerIndex >= drawerList.length - 1;
    } else {
      nav.hidden = true;
    }
  }

  function closeDrawer() {
    if (!drawerOpen) return;
    drawerOpen = false;
    drawerList = [];
    drawerIndex = -1;
    $('detailDrawer').classList.remove('open');
    $('detailDrawer').setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  init();
})();
