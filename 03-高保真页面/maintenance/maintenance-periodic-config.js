/* 项目周期运维配置：跨项目只读汇总页逻辑（对齐站内系统周期运维配置口径）。 */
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
  // 项目总览可排序列：项目名称、配置数/启用/停用/失效配置数、最近更新时间（排序状态由列头点击驱动）。
  const PROJECT_SORT_KEYS = {
    project: 'name',
    total: 'total',
    enabled: 'enabled',
    disabled: 'disabled',
    invalid: 'invalid',
    updatedAt: 'updated'
  };
  const PROJECT_NUMERIC_SORT_KEYS = ['total', 'enabled', 'disabled', 'invalid'];
  const CONFIG_COLUMNS = [
    { key: 'project', title: '项目名称', width: 124, left: true },
    { key: 'configName', title: '配置名称', width: 224, left: true },
    { key: 'models', title: '适用车型', width: 120, left: true },
    { key: 'state', title: '配置状态', width: 94 },
    { key: 'exempt', title: '豁免车辆状态', width: 236, left: true },
    { key: 'updatedAt', title: '最近更新时间', width: 152 },
    { key: 'updatedBy', title: '最近更新人', width: 100 },
    { key: 'action', title: '操作', width: 62, last: true }
  ];
  // 配置明细可排序列：项目名称、配置名称、配置状态、最近更新时间（点击列头切换正序/倒序，第三次恢复默认顺序）。
  const CONFIG_SORT_KEYS = {
    project: 'project',
    configName: 'configName',
    state: 'state',
    updatedAt: 'updatedAt'
  };
  // 配置状态排序枚举：正序为启用 → 停用 → 失效，倒序相反。
  const CONFIG_STATE_ORDER = { enabled: 0, disabled: 1, invalid: 2 };

  let view = 'project';
  let configStateTab = '';
  let projectSort = 'abnormal';
  let configSort = '';
  let activeKpi = 'projects';
  let currentPage = 1;
  let currentRows = [];
  let pager = null;
  let modalOpen = false;
  let lastFocus = null;

  const stateOf = (config) => D.configState(config);
  const invalidInfoOf = (config) => D.configInvalidInfo(config);
  const isPendingEffective = (config) => D.isPendingEffective(config);

  const stateTag = (state) => {
    const meta = STATE_META[state] || STATE_META.disabled;
    return '<span class="tag ' + meta.cls + '">' + meta.label + '</span>';
  };

  function init() {
    Common.initLayout({
      basePath: '../',
      sidebarId: 'sidebar',
      activeMenuId: 'maintenance-periodic-config',
      headerId: 'header'
    });
    renderSummary();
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
      invalid: 0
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
    });

    stats.enableRate = stats.totalConfigs ? Math.round((stats.enabled / stats.totalConfigs) * 100) : 0;
    return stats;
  }

  function renderSummary() {
    const stats = collectStats();
    const projectSubParts = ['全启用 ' + stats.fullEnabledProjects];
    if (stats.unenabledProjects) projectSubParts.push('含未启用 ' + stats.unenabledProjects);
    if (stats.noPlanProjects) projectSubParts.push('无检查标准 ' + stats.noPlanProjects);

    const enabledSub = stats.pendingEffective
      ? '含待生效 ' + stats.pendingEffective
      : '暂无待生效配置';

    const allConfigsSub = stats.totalConfigs
      ? ['启用 ' + stats.enabled, '停用 ' + stats.disabled, '失效 ' + stats.invalid].join(' · ')
      : '暂无配置';

    const cards = [
      {
        key: 'projects',
        label: '关联项目数',
        value: stats.projects,
        sub: projectSubParts.join(' · '),
        cls: ''
      },
      {
        key: 'allConfigs',
        label: '全部配置数',
        value: stats.totalConfigs,
        sub: allConfigsSub,
        cls: ''
      },
      {
        key: 'enabled',
        label: '启用配置数',
        value: stats.enabled,
        ratio: stats.totalConfigs ? stats.enableRate + '%' : '',
        sub: enabledSub,
        cls: 'is-green'
      },
      {
        key: 'disabled',
        label: '停用配置数',
        value: stats.disabled,
        sub: stats.disabled ? '暂停生成新任务' : '暂无停用配置',
        cls: 'is-gray'
      },
      {
        key: 'invalid',
        label: '失效配置数',
        value: stats.invalid,
        alert: stats.invalid > 0,
        sub: stats.invalid ? '关联检查标准停用或已删除' : '暂无失效配置',
        cls: 'is-red'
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

  
  function bindEvents() {
    $('summaryCards').addEventListener('click', (event) => {
      const card = event.target.closest('button[data-kpi]');
      if (!card) return;
      handleKpiClick(card.dataset.kpi);
    });

    $('viewTabs').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-view]');
      if (!button || button.dataset.view === view) return;
      switchView(button.dataset.view);
    });

    $('queryForm').addEventListener('submit', (event) => {
      event.preventDefault();
      submitQuery();
    });

    $('queryForm').addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      submitQuery();
    });

    $('tableHead').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-sort]');
      if (!button) return;
      if (view === 'project') toggleProjectSort(button.dataset.sort);
      else toggleConfigSort(button.dataset.sort);
    });

    $('tableBody').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const row = currentRows[Number(button.dataset.row)];
      if (!row) return;
      if (button.dataset.action === 'detail') {
        openDetailModal(row);
      }
      if (button.dataset.action === 'goto') {
        drillToProjectConfigs(row.project);
      }
    });

    $('detailClose').addEventListener('click', closeDetailModal);
    $('detailCloseFooter').addEventListener('click', closeDetailModal);
    // 点击遮罩、按 ESC 由公共 Common 弹窗逻辑统一关闭，并派发 modal:close
    $('detailModal').addEventListener('modal:close', onModalClosed);
  }

  function submitQuery() {
    activeKpi = '';
    configStateTab = '';
    applyFilters();
  }

  function clearConfigOnlyInputs() {
    $('q-start').value = '';
    $('q-end').value = '';
    configStateTab = '';
  }

  function handleKpiClick(key, forceActivate) {
    const toggleOff = !forceActivate && activeKpi === key;
    $('filterError').textContent = '';

    if (toggleOff || key === 'projects') {
      $('queryForm').reset();
      configStateTab = '';
      activeKpi = toggleOff ? '' : (key === 'projects' ? 'projects' : '');
      switchView('project');
      return;
    }

    if (key === 'allConfigs') {
      $('queryForm').reset();
      configStateTab = '';
      activeKpi = 'allConfigs';
      switchView('config');
      return;
    }

    if (key === 'enabled' || key === 'disabled' || key === 'invalid') {
      $('queryForm').reset();
      configStateTab = key;
      activeKpi = key;
      switchView('config');
      return;
    }
  }

  function drillToProjectConfigs(project) {
    // 从项目总览下钻到配置明细：清空明细侧旧筛选，并将项目名称带入关键词进行筛选。
    clearConfigOnlyInputs();
    $('q-keyword').value = project;
    $('filterError').textContent = '';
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
      ? '项目名称'
      : '项目 / 配置 / 车型';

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
      $('filterError').textContent = '更新时间开始日期不能晚于结束日期，请调整后重新检索。';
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
    const latest = configs.slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0] || null;
    return { project, plans, entries, configs, counts, latest };
  }

  function projectPriority(row) {
    if (row.counts.invalid > 0) return 0;
    if (row.counts.disabled > 0) return 1;
    if (row.plans.length > 0) return 2;
    return 3;
  }

  function projectSortState(key) {
    if (key === 'name') {
      if (projectSort === 'name-asc') return 'asc';
      if (projectSort === 'name-desc') return 'desc';
    }
    if (key === 'updated') {
      if (projectSort === 'updated-desc') return 'desc';
      if (projectSort === 'updated-asc') return 'asc';
    }
    if (PROJECT_NUMERIC_SORT_KEYS.includes(key)) {
      if (projectSort === key + '-asc') return 'asc';
      if (projectSort === key + '-desc') return 'desc';
    }
    return '';
  }

  function toggleProjectSort(key) {
    if (key === 'name') {
      projectSort = projectSort === 'name-asc' ? 'name-desc' : projectSort === 'name-desc' ? 'abnormal' : 'name-asc';
    } else if (key === 'updated') {
      projectSort = projectSort === 'updated-desc' ? 'updated-asc' : projectSort === 'updated-asc' ? 'abnormal' : 'updated-desc';
    } else if (PROJECT_NUMERIC_SORT_KEYS.includes(key)) {
      projectSort = projectSort === key + '-desc' ? key + '-asc' : projectSort === key + '-asc' ? 'abnormal' : key + '-desc';
    }
    currentPage = 1;
    if (pager) pager.setPage(1);
    renderTable();
  }

  function projectNumericSortValue(row, key) {
    if (key === 'total') return row.configs.length;
    return row.counts[key] || 0;
  }

  function projectRows() {
    const keyword = keywordValue();
    const rows = [];

    D.projects.forEach((project) => {
      const row = buildProjectRow(project);

      if (keyword && !project.toLowerCase().includes(keyword)) return;
      rows.push(row);
    });

    rows.sort((a, b) => {
      if (projectSort === 'name-asc') return a.project.localeCompare(b.project, 'zh-CN');
      if (projectSort === 'name-desc') return b.project.localeCompare(a.project, 'zh-CN');
      if (projectSort === 'updated-desc' || projectSort === 'updated-asc') {
        const ta = a.latest ? a.latest.updatedAt : '';
        const tb = b.latest ? b.latest.updatedAt : '';
        const cmp = ta < tb ? 1 : ta > tb ? -1 : 0;
        if (cmp !== 0) return projectSort === 'updated-desc' ? cmp : -cmp;
        return a.project.localeCompare(b.project, 'zh-CN');
      }
      const numericMatch = /^(total|enabled|disabled|invalid)-(asc|desc)$/.exec(projectSort);
      if (numericMatch) {
        const key = numericMatch[1];
        const va = projectNumericSortValue(a, key);
        const vb = projectNumericSortValue(b, key);
        if (va !== vb) return numericMatch[2] === 'desc' ? vb - va : va - vb;
        return a.project.localeCompare(b.project, 'zh-CN');
      }
      // 默认异常优先：含失效 -> 含停用 -> 全部启用 -> 无检查标准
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

  function configSortState(key) {
    if (configSort === key + '-asc') return 'asc';
    if (configSort === key + '-desc') return 'desc';
    return '';
  }

  function toggleConfigSort(key) {
    if (!key) return;
    // 文本与状态列首次点击正序，最近更新时间首次点击倒序（最新在前）；第三次点击恢复默认顺序。
    const ascFirst = key === 'project' || key === 'configName' || key === 'state';
    if (ascFirst) {
      configSort = configSort === key + '-asc' ? key + '-desc' : configSort === key + '-desc' ? '' : key + '-asc';
    } else {
      configSort = configSort === key + '-desc' ? key + '-asc' : configSort === key + '-asc' ? '' : key + '-desc';
    }
    currentPage = 1;
    if (pager) pager.setPage(1);
    renderTable();
  }

  function configDisplayName(row) {
    return row.config.configName || (row.plan.name + '任务配置');
  }

  function sortConfigRows(rows) {
    const match = /^(project|configName|state|updatedAt)-(asc|desc)$/.exec(configSort);
    if (!match) return rows;
    const key = match[1];
    const dir = match[2] === 'asc' ? 1 : -1;

    rows.sort((a, b) => {
      if (key === 'updatedAt') {
        const ta = a.config.updatedAt || '';
        const tb = b.config.updatedAt || '';
        if (!ta && !tb) return 0;
        // 更新时间缺失的记录无论正序倒序均排在末尾。
        if (!ta) return 1;
        if (!tb) return -1;
        return ta === tb ? 0 : (ta < tb ? -dir : dir);
      }
      if (key === 'state') {
        const sa = CONFIG_STATE_ORDER[a.state] == null ? 99 : CONFIG_STATE_ORDER[a.state];
        const sb = CONFIG_STATE_ORDER[b.state] == null ? 99 : CONFIG_STATE_ORDER[b.state];
        return sa === sb ? 0 : (sa < sb ? -dir : dir);
      }
      const va = key === 'project' ? a.project : configDisplayName(a);
      const vb = key === 'project' ? b.project : configDisplayName(b);
      const cmp = va.localeCompare(vb, 'zh-CN');
      return cmp === 0 ? 0 : cmp * dir;
    });
    return rows;
  }

  function scopedConfigRows() {
    const start = $('q-start').value;
    const end = $('q-end').value;
    const keyword = keywordValue();
    const rows = [];

    D.projects.forEach((project) => {
      D.applicablePlans(project).forEach((plan) => {
        const config = D.configFor(project, plan.id);
        if (!config) return;
        if (start || end) {
          const day = (config.updatedAt || '').slice(0, 10);
          if (start && day < start) return;
          if (end && day > end) return;
        }
        if (keyword) {
          const haystack = [project, config.configName]
            .concat(plan.models).join(' ').toLowerCase();
          if (!haystack.includes(keyword)) return;
        }
        rows.push({ project, plan, config, state: stateOf(config) });
      });
    });

    return rows;
  }

  function renderTable() {
    const columns = view === 'project' ? PROJECT_COLUMNS : CONFIG_COLUMNS;
    let rows;
    if (view === 'project') {
      rows = projectRows();
    } else {
      let scoped = scopedConfigRows();
      if (configStateTab) scoped = scoped.filter((row) => row.state === configStateTab);
      rows = sortConfigRows(scoped);
    }
    currentRows = rows;

    $('tableCols').innerHTML = columns.map((column) =>
      '<col style="width:' + column.width + 'px">'
    ).join('');
    $('tableHead').innerHTML = columns.map((column) => {
      const sortKey = view === 'project' ? PROJECT_SORT_KEYS[column.key] : CONFIG_SORT_KEYS[column.key];
      if (!sortKey) {
        return '<th scope="col"' + (column.left ? ' class="pc-th-left"' : '') + '>' + column.title + '</th>';
      }
      const state = view === 'project' ? projectSortState(sortKey) : configSortState(sortKey);
      const ariaSort = state === 'asc' ? 'ascending' : state === 'desc' ? 'descending' : 'none';
      let hint;
      if (view === 'project') {
        if (sortKey === 'name') {
          hint = '点击排序：项目名称升序 → 降序 → 恢复异常优先';
        } else if (sortKey === 'updated') {
          hint = '点击排序：最近更新时间降序 → 升序 → 恢复异常优先';
        } else {
          hint = '点击排序：' + column.title + '倒序 → 正序 → 恢复异常优先';
        }
      } else if (sortKey === 'project') {
        hint = '点击排序：项目名称正序 → 倒序 → 恢复默认';
      } else if (sortKey === 'configName') {
        hint = '点击排序：配置名称正序 → 倒序 → 恢复默认';
      } else if (sortKey === 'state') {
        hint = '点击排序：配置状态正序（启用→停用→失效） → 倒序 → 恢复默认';
      } else {
        hint = '点击排序：最近更新时间倒序 → 正序 → 恢复默认';
      }
      return '<th scope="col"' + (column.left ? ' class="pc-th-left"' : '') + ' aria-sort="' + ariaSort + '">' +
        '<button type="button" class="pc-th-sort' + (state ? ' is-' + state : '') + '"' +
        ' data-sort="' + sortKey + '" title="' + hint + '">' +
        '<span>' + column.title + '</span>' +
        '<span class="pc-sort-indicator" aria-hidden="true"><i></i><i></i></span>' +
      '</button></th>';
    }).join('');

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

    $('pageCount').textContent = '共 ' + total + ' 条';

    const wrapper = $('tableWrap');
    wrapper.dataset.fixedMinWidth = view === 'project' ? '1020px' : '1100px';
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

  function formatExemptText(config) {
    const statuses = (config.asset || []).concat(config.service || []);
    return statuses.length ? statuses.join('、') : '不豁免';
  }

  function configRowHtml(row, index) {
    const { project, plan, config, state } = row;
    const invalidInfo = invalidInfoOf(config);
    const exemptText = formatExemptText(config);

    const configTitle = config.configName || (plan.name + '任务配置');
    const updatedAt = config.updatedAt
      ? '<span class="pc-time">' + esc(config.updatedAt) + '</span>'
      : '<span class="pc-muted-dash">—</span>';
    const updatedBy = config.updatedBy
      ? esc(config.updatedBy)
      : '<span class="pc-muted-dash">—</span>';

    return '<tr>' +
      '<td class="pc-cell-left" title="' + esc(project) + '"><span class="pc-cell-title">' + esc(project) + '</span></td>' +
      '<td class="pc-cell-left" title="' + esc(configTitle) + '"><span class="pc-cell-title">' + esc(configTitle) + '</span></td>' +
      '<td class="pc-cell-left" title="' + esc(plan.models.join('、')) + '">' + esc(plan.models.join('、')) + '</td>' +
      '<td title="' + esc(state === 'invalid' && invalidInfo ? invalidInfo.type + (invalidInfo.at ? ' · ' + invalidInfo.at : '') : '') + '">' + stateTag(state) +
        (state === 'invalid' && invalidInfo ? '<span class="pc-cell-sub is-danger-sub">' + esc(invalidInfo.type) + '</span>' : '') +
      '</td>' +
      '<td class="pc-cell-left" title="' + esc(exemptText) + '"><span class="pc-cell-title">' + esc(exemptText) + '</span></td>' +
      '<td>' + updatedAt + '</td>' +
      '<td>' + updatedBy + '</td>' +
      '<td><button type="button" class="btn-link pc-link" data-action="detail" data-row="' + index + '">详情</button></td>' +
    '</tr>';
  }

  function openDetailModal(row) {
    if (!row) return;
    if (!modalOpen) lastFocus = document.activeElement;
    renderDetailModal(row);
    $('detailBody').scrollTop = 0;

    Common.openModal('detailModal');
    document.body.style.overflow = 'hidden';
    modalOpen = true;
    $('detailClose').focus();
  }

  function renderDetailModal(row) {
    const view = window.PeriodicConfigDetail.render(row);
    $('detailTitle').innerHTML = view.title;
    $('detailSub').innerHTML = view.sub;
    $('detailBody').innerHTML = view.body;
  }

  function closeDetailModal() {
    Common.closeModal('detailModal');
  }

  function onModalClosed() {
    if (!modalOpen) return;
    modalOpen = false;
    document.body.style.overflow = '';
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    lastFocus = null;
  }

  init();
})();
