/**
 * 车辆管理系统 - 公共组件库
 * 包含：侧边栏、头部、面包屑、分页、Toast提示等
 */
const Common = {
  // ===== 导航配置（严格按 01-需求文档/页面框架.md 的三级结构） =====
  // 顶部为一级模块，侧栏展示该模块的二级和三级菜单；disabled 表示页面尚未实现。
  menuConfig: [
    { id: 'vehicle', label: '车辆管理', symbol: '车', groups: [
      { label: '车辆管理', symbol: '车', items: [
        { label: '车辆建档', id: 'vehicle-register', href: 'vehicle-register/vehicle-register-list.html' },
        { label: '车辆资产管理', id: 'asset-manage', href: 'vehicle-asset/vehicle-asset-list.html' },
        { label: '标签管理', id: 'tag-manage', href: 'vehicle-tag/tag-manage-list.html' },
        { label: '车型管理', id: 'vehicle-model', href: 'vehicle-model/vehicle-model-list.html' },
        { label: '设备管理', id: 'device-manage', href: 'vehicle-device/vehicle-device-list.html' },
      ]},
      { label: '资产管理', symbol: '资', items: [
        { label: '车辆资产盘点', id: 'asset-inventory', disabled: true },
        { label: '车辆资产信息维护', id: 'asset-maintain', disabled: true },
      ]},
      { label: 'SIM 卡管理', symbol: '卡', items: [
        { label: 'SIM卡台账', id: 'sim-ledger', href: 'sim-card/sim-card-list.html' },
        { label: 'SIM卡流量明细', id: 'sim-traffic-detail', href: 'sim-card/sim-card-traffic-detail.html' },
        { label: '车辆流量明细', id: 'vehicle-traffic-detail', href: 'sim-card/vehicle-traffic-detail.html' },
      ]},
    ]},
    { id: 'operation', label: '运行监管', symbol: '运', groups: [
      { label: '车辆调度', symbol: '调', items: [
        { label: '可用车辆库', id: 'transfer-available', href: 'vehicle-dispatch/dispatch-vehicle-list.html' },
        { label: '调度记录管理', id: 'transfer-apply', href: 'vehicle-dispatch/dispatch-record-list.html' },
      ]},
      { label: '实时监管', symbol: '监', items: [
        { label: '车辆监管一张图', id: 'vehicle-monitor', href: 'monitor/vehicle-monitor.html' },
        { label: '车辆运行数据', id: 'vehicle-runtime', href: 'monitor/vehicle-running-data.html' },
      ]},
      { label: '异常事件', symbol: '异', items: [
        { label: '车辆故障信息', id: 'vehicle-fault', href: 'monitor/vehicle-fault-info.html' },
        { label: '车辆异常记录', id: 'vehicle-alert', href: 'monitor/vehicle-anomaly-records.html' },
      ]},
      { label: '车辆运营', symbol: '营', items: [
        { label: '用车记录', id: 'vehicle-use-records', href: 'vehicle-operation/vehicle-use-records.html' },
      ]},
    ]},
    { id: 'maintenance', label: '维保管理', symbol: '维', groups: [
      { label: '维修管理', symbol: '修', items: [
        { label: '维修申请工单', id: 'repair-apply', disabled: true },
        { label: '维修结算单', id: 'repair-settle', disabled: true },
      ]},
      { label: '日常维护管理', symbol: '日', items: [
        { label: '整体维护计划', id: 'maintenance-plan', href: 'maintenance/maintenance-plan-list.html' },
        { label: '维护任务配置', id: 'maintenance-config', href: 'maintenance/maintenance-task-config-list.html' },
        { label: '维护任务台账', id: 'maintenance-task', href: 'maintenance/maintenance-task-list.html' },
      ]},
      { label: '保养管理', symbol: '保', items: [
        { label: '保养任务清单', id: 'maintain-task', disabled: true },
        { label: '保养结算单', id: 'maintain-settle', disabled: true },
      ]},
    ]},
    { id: 'compliance', label: '合规与风险', symbol: '合', groups: [
      { label: '合规管理', symbol: '规', items: [
        { label: '保险管理', id: 'insurance', disabled: true },
        { label: '年检管理', id: 'annual-inspect', disabled: true },
        { label: '证照管理', id: 'license', disabled: true },
        { label: '到期预警', id: 'expire-warn', disabled: true },
      ]},
      { label: '风险管理', symbol: '险', items: [
        { label: '违章记录', id: 'violation-record', disabled: true },
        { label: '违章费用', id: 'violation-fee', disabled: true },
        { label: '事故记录', id: 'accident-record', disabled: true },
        { label: '事故理赔', id: 'accident-claim', disabled: true },
      ]},
    ]},
    { id: 'expense', label: '费用管理', symbol: '费', groups: [
      { label: '能耗费用', symbol: '能', items: [
        { label: '加油费明细台账', id: 'fuel-fee', href: 'expense/fuel-fee-ledger.html' },
        { label: '加水费用明细台账', id: 'water-fee', href: 'expense/water-fee-ledger.html' },
        { label: '充电费用明细台账', id: 'charge-fee', href: 'expense/charge-fee-ledger.html' },
      ]},
      { label: '维修保养费用', symbol: '修', items: [
        { label: '维修费用明细台账', id: 'repair-fee', disabled: true },
        { label: '保养费用明细台账', id: 'maintain-fee', disabled: true },
        { label: '耗材费用明细台账', id: 'material-fee', disabled: true },
      ]},
      { label: '合规与风险费用', symbol: '险', items: [
        { label: '证照办理费用明细台账', id: 'license-fee', disabled: true },
        { label: '保险费用明细台账', id: 'insurance-fee', disabled: true },
        { label: '税费明细台账', id: 'tax-fee', disabled: true },
        { label: '违章费用明细台账', id: 'violation-fee-ledger', disabled: true },
        { label: '自费理赔费用明细台账', id: 'claim-fee', disabled: true },
      ]},
      { label: '流量费用', symbol: '流', items: [
        { label: '流量套餐管理', id: 'data-plan', disabled: true },
        { label: '流量费用明细', id: 'data-fee', href: 'expense/traffic-fee-ledger.html' },
      ]},
      { label: 'AI推理服务费用', symbol: 'AI', items: [
        { label: '模型套餐管理', id: 'model-plan', disabled: true },
        { label: '模型费用明细', id: 'model-fee', disabled: true },
      ]},
      { label: '其他费用', symbol: '其', items: [
        { label: '通行费明细台账', id: 'toll-fee', disabled: true },
        { label: '停车费明细台账', id: 'parking-fee', disabled: true },
        { label: '运输费明细台账', id: 'transport-fee', disabled: true },
      ]},
      { label: '费用分析', symbol: '析', items: [
        { label: '加油费用分析', id: 'fuel-analysis', disabled: true },
        { label: '加水费用分析', id: 'water-analysis', disabled: true },
        { label: '充电费用分析', id: 'charge-analysis', disabled: true },
        { label: '单车成本分析', id: 'vehicle-cost-analysis', disabled: true },
      ]},
      { label: '单车费用管理', symbol: '车', items: [
        { label: '单车费用台账', id: 'vehicle-expense-ledger', href: 'expense/vehicle-expense-ledger.html' },
      ]},
    ]},
    { id: 'exit', label: '退出管理', symbol: '退', groups: [
      { label: '退出管理', symbol: '退', items: [
        { label: '退出申请', id: 'exit-apply', disabled: true },
        { label: '退出审批', id: 'exit-approve', disabled: true },
        { label: '车辆处置', id: 'exit-dispose', disabled: true },
        { label: '车辆归档', id: 'exit-archive', disabled: true },
      ]},
    ]},
    { id: 'analysis', label: '数据分析', symbol: '数', groups: [
      { label: '车辆报表', symbol: '报', items: [
        { label: '行驶时长', id: 'driving-duration', disabled: true },
        { label: '里程统计', id: 'mileage-statistics', disabled: true },
        { label: '油耗分析', id: 'fuel-consumption', disabled: true },
        { label: '电耗分析', id: 'energy-consumption', disabled: true },
      ]},
      { label: '车辆健康报告', symbol: '健', items: [{ label: '车辆健康报告', id: 'vehicle-health', disabled: true }] },
      { label: '自动驾驶行为分析', symbol: '驾', items: [{ label: '自动驾驶行为分析', id: 'autonomous-analysis', disabled: true }] },
      { label: '单车成本分析', symbol: '成', items: [{ label: '单车成本分析', id: 'single-vehicle-cost', disabled: true }] },
    ]},
    { id: 'system', label: '系统管理', symbol: '系', groups: [
      { label: '规则配置', symbol: '规', items: [
        { label: '预警规则配置', id: 'alert-config', disabled: true },
        { label: '维保策略管理', id: 'maintenance-strategy', disabled: true },
      ]},
      { label: '权限管理', symbol: '权', items: [{ label: '权限管理', id: 'permission-manage', disabled: true }] },
    ]},
  ],

  /**
   * 初始化整体布局（侧边栏+头部）
   * @param {Object} opts
   *   - sidebarId: 侧边栏容器ID
   *   - activeMenuId: 当前激活菜单项ID
   *   - headerId: 头部容器ID（null则不渲染头部）
   *   - breadcrumbs: 面包屑数组 [{label, href?}]
   *   - headerOptions: 头部附加选项 {userName?}；项目入口统一展示，兼容旧页面的 showProject 配置。
   */
  initLayout(opts) {
    this._basePath = opts.basePath || '';
    this._activeMenuId = opts.activeMenuId;
    this._headerOptions = opts.headerOptions || {};
    this._activeTopId = this.getTopModuleByActive(opts.activeMenuId)?.id || this.menuConfig[0].id;
    if (opts.sidebarId) this.renderSidebar(opts.sidebarId, opts.activeMenuId, this._activeTopId);
    if (opts.headerId) {
      this.renderHeader(opts.headerId, this._headerOptions);
      this.mountAppShell(opts.headerId);
    }
    this.restoreSidebarState();
    this.bindGlobalEvents();
  },

  // ===== 由末级菜单反查所属一级模块 =====
  getTopModuleByActive(activeMenuId) {
    return this.menuConfig.find(module => module.groups.some(group => group.items.some(item => item.id === activeMenuId)));
  },

  getModuleName(activeMenuId) {
    const module = this.getTopModuleByActive(activeMenuId);
    return module ? module.label : '';
  },

  // ===== 获取一级模块内首个可访问的三级页面 =====
  getFirstAvailableMenuItem(moduleId) {
    const module = this.menuConfig.find(item => item.id === moduleId);
    if (!module) return null;
    for (const group of module.groups) {
      const item = group.items.find(menuItem => !menuItem.disabled && menuItem.href);
      if (item) return item;
    }
    return null;
  },

  // ===== 侧边栏渲染：二级分组 + 三级功能 =====
  renderSidebar(containerId, activeMenuId, topModuleId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const module = this.menuConfig.find(item => item.id === topModuleId) || this.menuConfig[0];

    let html = '<div class="sidebar-brand"><span class="sidebar-brand-mark">车</span><span class="sidebar-brand-text">车辆管理系统</span></div>';
    html += '<nav class="sidebar-nav">';
    module.groups.forEach((group, index) => {
      const hasActive = group.items.some(item => item.id === activeMenuId);
      const openCls = hasActive || (!activeMenuId && index === 0) ? ' open' : '';
      html += `<div class="side-group${openCls}">`;
      html += `<button class="side-group-toggle" type="button" onclick="Common.toggleMenuGroup(this)" title="${group.label}"><span class="side-group-symbol">${group.symbol}</span><span class="side-group-label">${group.label}</span><span class="group-arrow">⌄</span></button>`;
      html += '<div class="side-group-items">';
      group.items.forEach(item => {
        const isDisabled = item.disabled;
        const cls = ['side-menu-item', item.id === activeMenuId ? 'active' : '', isDisabled ? 'disabled' : ''].filter(Boolean).join(' ');
        const href = !isDisabled && item.href ? (this._basePath + item.href) : 'javascript:;';
        const suffix = isDisabled ? '<span class="menu-item-badge">未开放</span>' : '';
        html += `<a class="${cls}" href="${href}" data-id="${item.id}"${isDisabled ? ' onclick="return false;"' : ''}>${item.label}${suffix}</a>`;
      });
      html += '</div></div>';
    });
    html += '</nav><div class="sidebar-footer"><button class="sidebar-collapse" type="button" onclick="Common.toggleSidebar()" aria-label="收起或展开侧边导航" title="收起或展开侧边导航"><span class="collapse-icon">‹</span><span class="collapse-label">收起侧栏</span></button></div>';
    container.innerHTML = html;
  },

  // ===== 菜单组展开/收起 =====
  toggleMenuGroup(titleEl) {
    const group = titleEl.parentElement;
    group.classList.toggle('open');
  },

  // ===== 顶部一级模块导航 =====
  renderHeader(containerId, options) {
    const container = document.getElementById(containerId);
    if (!container) return;

    let html = '<a class="header-brand" href="' + this._basePath + 'index.html" aria-label="返回页面索引"><span class="header-brand-mark">车</span><span class="header-brand-name">车辆管理系统</span></a>';
    html += '<nav class="top-module-nav" aria-label="一级模块">';
    this.menuConfig.forEach(module => {
      const active = module.id === this._activeTopId ? ' active' : '';
      html += `<button class="top-module-item${active}" type="button" onclick="Common.selectTopModule('${module.id}')">${module.label}</button>`;
    });
    html += '</nav><div class="header-right">';
    // 本阶段仅演示全局项目选择，不过滤业务数据或实现真实权限。
    html += '<div class="project-select"><button class="project-trigger" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="headerProjectPanel" onclick="Common.toggleProjectMenu(this)">' +
      '<svg class="project-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 13.5V3.5h7v10M9.5 6.5h4v7M1.5 13.5h13M5 6h2M5 9h2M5 12h2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '<span class="project-current"></span><svg class="project-chevron" width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '<div class="project-dropdown" id="headerProjectPanel" role="dialog" aria-label="项目查看范围" hidden><div class="project-heading"><span>项目查看范围</span><span class="project-total">8 个项目</span></div>' +
      '<div class="project-search"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="6.8" cy="6.8" r="4.3" stroke="currentColor" stroke-width="1.3"/><path d="m10 10 3.5 3.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>' +
      '<input id="headerProjectSearch" type="search" placeholder="搜索项目名称" aria-label="搜索项目名称" autocomplete="off" oninput="Common.renderProjectOptions(this.value)"></div>' +
      '<div class="project-options" id="headerProjectOptions" role="listbox" aria-label="选择项目"></div><div class="project-empty" role="status" hidden>未找到匹配项目<span>请尝试其他关键词</span></div></div></div>';
    html += '<div class="user-menu"><button class="user-info" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="headerUserMenu" onclick="Common.toggleUserMenu(this)"><span class="user-avatar" aria-hidden="true"></span><span class="user-name"></span><svg class="user-chevron" width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="user-dropdown" id="headerUserMenu" role="menu" hidden><button class="user-logout" type="button" role="menuitem" onclick="Common.requestLogout()"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 3H3v10h3M6 8h7m-3-3 3 3-3 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>退出登录</button></div></div>';
    html += '</div>';

    container.innerHTML = html;
    container.className = 'global-header';
    const name = this.normalizeUserName(options && options.userName) || this.getCurrentUser().name;
    container.querySelector('.user-name').textContent = name;
    container.querySelector('.user-avatar').textContent = Array.from(name)[0];
    container.querySelector('.user-info').title = name;
    container.querySelector('.user-info').setAttribute('aria-label', name + '，用户菜单');
    this.updateProjectTrigger();
    this.renderProjectOptions();
  },

  // ===== 公共项目切换：静态示意，项目名称复用车辆资产页的现有示例 =====
  projectStorageKey: 'vehicle-system-project-preview',
  projectOptions: [
    { id: 'jiading-rd', name: '嘉定研发' },
    { id: 'jiaobei', name: '椒北街道' },
    { id: 'jingkai-east', name: '经开东区项目' },
    { id: 'jinghu', name: '镜湖区项目' },
    { id: 'jiujiang-north', name: '鸠江江北项目' },
    { id: 'jiujiang-development', name: '鸠江开发区项目' },
    { id: 'jiujiang', name: '鸠江项目' },
    { id: 'lingshui', name: '陵水项目' },
  ],
  getProjectStorageKey() {
    const name = this.normalizeUserName(this._headerOptions && this._headerOptions.userName) || this.getCurrentUser().name;
    return this.projectStorageKey + ':' + name;
  },
  getSelectedProject() {
    let id = 'all';
    try { id = window.localStorage.getItem(this.getProjectStorageKey()) || 'all'; }
    catch (e) { id = this._previewProjectId || 'all'; }
    return this.projectOptions.find(project => project.id === id) || { id: 'all', name: '全部授权项目' };
  },
  updateProjectTrigger() {
    const trigger = document.querySelector('.project-trigger');
    if (!trigger) return;
    const project = this.getSelectedProject();
    trigger.querySelector('.project-current').textContent = project.name;
    trigger.title = project.name;
    trigger.setAttribute('aria-label', '项目查看范围：' + project.name + '，切换项目');
  },
  renderProjectOptions(query = '') {
    const list = document.getElementById('headerProjectOptions');
    if (!list) return;
    const selected = this.getSelectedProject();
    const matches = this.projectOptions.filter(project => project.name.includes(query.trim()));
    const options = [{ id: 'all', name: '全部授权项目' }, ...matches];
    list.innerHTML = options.map(project => {
      const active = project.id === selected.id;
      return `<button class="project-option${project.id === 'all' ? ' project-option-all' : ''}${active ? ' selected' : ''}" type="button" role="option" aria-selected="${active}" data-project-id="${project.id}" onclick="Common.selectProject('${project.id}')"><span class="project-option-name">${project.name}</span><svg class="project-check" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3 8 3.2 3.2L13 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
    }).join('');
    document.querySelector('.project-empty').hidden = matches.length > 0;
  },
  toggleProjectMenu(button) {
    const panel = button.parentElement.querySelector('.project-dropdown');
    if (button.getAttribute('aria-expanded') === 'true') { this.closeProjectMenu(true); return; }
    this.closeUserMenu();
    const search = panel.querySelector('input');
    search.value = '';
    this.renderProjectOptions();
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    search.focus();
  },
  closeProjectMenu(restoreFocus = false) {
    const button = document.querySelector('.project-trigger[aria-expanded="true"]');
    if (!button) return;
    button.setAttribute('aria-expanded', 'false');
    button.parentElement.querySelector('.project-dropdown').hidden = true;
    if (restoreFocus) button.focus();
  },
  selectProject(id) {
    if (id !== 'all' && !this.projectOptions.some(project => project.id === id)) return;
    this._previewProjectId = id;
    try { window.localStorage.setItem(this.getProjectStorageKey(), id); } catch (e) { /* 受限存储时保留本页选择。 */ }
    this.updateProjectTrigger();
    this.renderProjectOptions();
    this.closeProjectMenu(true);
  },

  // ===== 用户名称：由页面配置或共享用户信息提供，静态预览默认管理员 =====
  userStorageKey: 'vehicle-system-current-user',
  normalizeUserName(name) {
    return typeof name === 'string' ? name.trim() : '';
  },
  getCurrentUser() {
    try {
      const user = JSON.parse(window.localStorage.getItem(this.userStorageKey));
      const name = this.normalizeUserName(user && user.name);
      if (name) return { name };
    } catch (e) {
      // 沿用静态原型的管理员默认预览。
    }
    return { name: '管理员' };
  },
  setCurrentUser(name) {
    name = this.normalizeUserName(name);
    if (!name) throw new Error('请输入用户名称');
    window.localStorage.setItem(this.userStorageKey, JSON.stringify({ name }));
    if (document.getElementById('header')) this.renderHeader('header', this._headerOptions);
  },
  toggleUserMenu(button) {
    this.closeProjectMenu();
    const menu = button.parentElement.querySelector('.user-dropdown');
    const open = button.getAttribute('aria-expanded') !== 'true';
    menu.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  },
  closeUserMenu(restoreFocus = false) {
    const button = document.querySelector('.user-info[aria-expanded="true"]');
    if (!button) return;
    button.setAttribute('aria-expanded', 'false');
    button.parentElement.querySelector('.user-dropdown').hidden = true;
    if (restoreFocus) button.focus();
  },
  requestLogout() {
    this.closeUserMenu(true);
    this.showToast('退出登录功能暂未开放', 'info');
  },

  selectTopModule(moduleId) {
    if (moduleId === this._activeTopId) return;
    this._activeTopId = moduleId;
    const module = this.menuConfig.find(item => item.id === moduleId);
    const firstPage = this.getFirstAvailableMenuItem(moduleId);
    if (firstPage) {
      window.location.href = this._basePath + firstPage.href;
      return;
    }

    // 当前模块尚无可访问页面时，保留模块切换并明确反馈，避免继续展示旧模块的选中状态。
    this.renderSidebar('sidebar', null, moduleId);
    this.renderHeader('header', this._headerOptions);
    this.restoreSidebarState();
    if (module) this.showToast(`${module.label}暂无可访问页面`, 'info');
  },

  mountAppShell(headerId) {
    const header = document.getElementById(headerId);
    const layout = header && header.closest('.layout');
    if (!header || !layout || layout.parentElement.classList.contains('app-shell')) return;
    const shell = document.createElement('div');
    shell.className = 'app-shell';
    layout.parentNode.insertBefore(shell, layout);
    shell.appendChild(header);
    shell.appendChild(layout);
  },

  restoreSidebarState() {
    const shell = document.querySelector('.app-shell');
    if (!shell) return;
    try {
      if (window.localStorage.getItem('vehicle-system-sidebar-collapsed') === '1') shell.classList.add('sidebar-collapsed');
    } catch (e) {
      // 静态文件或受限浏览器禁止本地存储时，使用默认展开状态。
    }
  },

  toggleSidebar() {
    const shell = document.querySelector('.app-shell');
    if (!shell) return;
    const collapsed = shell.classList.toggle('sidebar-collapsed');
    try {
      window.localStorage.setItem('vehicle-system-sidebar-collapsed', collapsed ? '1' : '0');
    } catch (e) {
      // 本地存储不可用不影响本次会话中的折叠交互。
    }
  },

  // ===== 弹窗开关 & 全局交互（规范三.3：遮罩可关闭）=====
  _eventsBound: false,
  bindGlobalEvents() {
    if (this._eventsBound) return;
    this._eventsBound = true;

    document.addEventListener('click', e => {
      if (!e.target.closest('.user-menu')) this.closeUserMenu();
      if (!e.target.closest('.project-select')) this.closeProjectMenu();
      const overlay = e.target.closest && e.target.closest('.modal-overlay');
      if (overlay && e.target === overlay) this.closeModal(overlay);
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' && e.target.matches('.project-trigger')) {
        e.preventDefault();
        if (e.target.getAttribute('aria-expanded') !== 'true') this.toggleProjectMenu(e.target);
        document.querySelector('.project-option').focus();
      } else if (e.target.closest('.project-dropdown') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        const options = Array.from(document.querySelectorAll('.project-option'));
        const index = options.indexOf(e.target);
        const next = index < 0 ? (e.key === 'ArrowDown' ? 0 : options.length - 1) : (index + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
        options[next].focus();
      } else if (e.key === 'Enter' && e.target.matches('#headerProjectSearch')) {
        e.preventDefault();
        const matches = Array.from(document.querySelectorAll('.project-option:not(.project-option-all)'));
        if (matches.length === 1) this.selectProject(matches[0].dataset.projectId);
      }
      if (e.key === 'ArrowDown' && e.target.matches('.user-info')) {
        e.preventDefault();
        if (e.target.getAttribute('aria-expanded') !== 'true') this.toggleUserMenu(e.target);
        e.target.parentElement.querySelector('.user-logout').focus();
      }
      if (e.key !== 'Escape') return;
      this.closeProjectMenu(true);
      this.closeUserMenu(true);
      const opened = document.querySelectorAll('.modal-overlay.active');
      if (opened.length) this.closeModal(opened[opened.length - 1]);
    });
    document.addEventListener('focusin', e => {
      if (!e.target.closest('.user-menu')) this.closeUserMenu();
      if (!e.target.closest('.project-select')) this.closeProjectMenu();
    });
    window.addEventListener('storage', e => {
      if (e.key === this.getProjectStorageKey() || e.key === null) {
        this.updateProjectTrigger();
        this.renderProjectOptions(document.getElementById('headerProjectSearch')?.value || '');
      }
      if (e.key !== this.userStorageKey) return;
      this.renderHeader('header', this._headerOptions);
    });
  },
  openModal(id) {
    const el = typeof id === 'string' ? document.getElementById(id) : id;
    if (el) el.classList.add('active');
  },
  /**
   * 关闭弹窗
   * 关闭后会派发 `modal:close` 事件（bubbles），页面可通过
   *   document.getElementById('xxxModal').addEventListener('modal:close', cleanupFn)
   * 挂接清理逻辑（重置表单、清空已选集合等），
   * 保证「点遮罩关闭」与「点 × / 取消关闭」行为一致。
   */
  closeModal(id) {
    const el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el) return;
    // 防重入：已关闭的弹窗不再重复派发关闭事件
    const wasActive = el.classList.contains('active');
    if (el.dataset && el.dataset.transient) {
      el.remove();
      if (wasActive) el.dispatchEvent(new CustomEvent('modal:close', { bubbles: true }));
      return;
    }
    if (!wasActive) return;
    el.classList.remove('active');
    el.dispatchEvent(new CustomEvent('modal:close', { bubbles: true }));
  },

  /**
   * 规范化确认弹窗（替代原生 confirm）
   * @param {Object} opts { title, content, okText, cancelText, danger, onOk, onCancel }
   *   onCancel：可选，点击"取消"按钮时触发（右上角 × 仅关闭、不触发）
   */
  confirm(opts) {
    const o = Object.assign({ title: '提示', content: '', okText: '确定', cancelText: '取消', danger: false }, opts);
    const old = document.getElementById('commonConfirmModal');
    if (old) old.remove();

    const wrap = document.createElement('div');
    wrap.id = 'commonConfirmModal';
    wrap.className = 'modal-overlay active';
    wrap.dataset.transient = '1';
    wrap.innerHTML =
      '<div class="modal-box" style="width:420px">' +
        '<div class="modal-header"><h3>' + o.title + '</h3>' +
          '<button class="modal-close" type="button" data-act="close">×</button></div>' +
        '<div class="modal-body" style="display:flex;gap:12px;align-items:flex-start">' +
          '<span style="font-size:22px;color:var(--warning);line-height:1.2">⚠</span>' +
          '<div style="font-size:14px;line-height:22px;color:var(--text-primary)">' + o.content + '</div>' +
        '</div>' +
        '<div class="modal-footer">' +
          '<button class="btn" type="button" data-act="cancel">' + o.cancelText + '</button>' +
          '<button class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" type="button" data-act="ok">' + o.okText + '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);

    const close = () => wrap.remove();
    wrap.addEventListener('click', e => {
      const act = e.target.getAttribute && e.target.getAttribute('data-act');
      if (act === 'ok') { close(); if (o.onOk) o.onOk(); }
      else if (act === 'cancel') { close(); if (o.onCancel) o.onCancel(); }
      else if (act === 'close') { close(); }
    });
  },

  // ===== 分页渲染 =====
  // 规范二.3：表格下方显示数据总数、当前页码、每页显示数量、总页数
  _pageCallbacks: {},
  _paginationInstances: {},
  renderPagination(opts) {
    const { total, currentPage, pageSize, containerId, infoId, pageInfoId, onPageChange } = opts;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const container = document.getElementById(containerId);
    const infoEl = infoId ? document.getElementById(infoId) : null;

    if (infoEl) infoEl.textContent = total;

    // 当前页码 / 总页数
    const pageInfoEl = pageInfoId ? document.getElementById(pageInfoId) : null;
    if (pageInfoEl) pageInfoEl.textContent = `第 ${currentPage} / ${totalPages} 页`;

    if (!container) return;

    // 所有列表统一使用 components/pagination-component.js。保留旧调用签名，
    // 页面无需改写分页回调即可迁移到公共组件。
    if (window.Pagination) {
      const oldPager = this._paginationInstances[containerId];
      if (oldPager) oldPager.destroy();
      const area = container.closest('.pagination-area');
      const legacySize = area && area.querySelector('.page-size-select, .page-size');
      const options = legacySize ? Array.from(legacySize.options).map(option => parseInt(option.value, 10)).filter(Boolean) : [10, 20, 50, 100];
      if (options.indexOf(parseInt(pageSize, 10)) === -1) options.unshift(parseInt(pageSize, 10));
      if (legacySize) legacySize.style.display = 'none';
      const pager = new window.Pagination({
        container: containerId,
        currentPage,
        pageSize,
        pageSizeOptions: options.length ? options : [10, 20, 50, 100],
        showStats: false,
        showPageSize: !!legacySize,
        onPageChange: page => { if (onPageChange) onPageChange(page); },
        onPageSizeChange: size => {
          if (!legacySize) return;
          legacySize.value = String(size);
          if (typeof legacySize.onchange === 'function') legacySize.onchange();
        }
      });
      pager.setTotal(total);
      this._paginationInstances[containerId] = pager;
      container.dataset.publicPagination = 'true';
      return;
    }

    // 回调以容器 ID 为键覆盖注册，避免重复渲染时回调累积
    const cbId = containerId;
    this._pageCallbacks[cbId] = onPageChange;

    let html = '';
    html += `<button class="page-btn" ${currentPage<=1?'disabled':''} onclick="Common._pgGo('${cbId}',1)">«</button>`;
    html += `<button class="page-btn" ${currentPage<=1?'disabled':''} onclick="Common._pgGo('${cbId}',${currentPage-1})">‹</button>`;
    let start = Math.max(1, currentPage - 2);
    let end = Math.min(totalPages, start + 4);
    if (end - start < 4) start = Math.max(1, end - 4);
    for (let i = start; i <= end; i++) {
      html += `<button class="page-btn${i===currentPage?' active':''}" onclick="Common._pgGo('${cbId}',${i})">${i}</button>`;
    }
    html += `<button class="page-btn" ${currentPage>=totalPages?'disabled':''} onclick="Common._pgGo('${cbId}',${currentPage+1})">›</button>`;
    html += `<button class="page-btn" ${currentPage>=totalPages?'disabled':''} onclick="Common._pgGo('${cbId}',${totalPages})">»</button>`;

    container.innerHTML = html;
  },
  _pgGo(cbId, page) {
    const cb = this._pageCallbacks[cbId];
    if (cb) cb(page);
  },

  // ===== Toast 提示 =====
  showToast(msg, type = 'info') {
    const existing = document.querySelector('.toast-container');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = `toast-container toast-${type}`;
    const iconMap = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
    toast.innerHTML = `<span class="toast-icon">${iconMap[type] || 'ℹ'}</span><span class="toast-msg">${msg}</span>`;
    document.body.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 2500);
  },
};
