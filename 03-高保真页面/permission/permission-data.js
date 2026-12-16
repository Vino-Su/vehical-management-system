/**
 * 权限管理 - 原型数据与本地存储
 *
 * 口径：
 * - 初始权限树由当前可访问菜单生成：一级模块 -> 二级分组 -> 三级页面 -> 查看操作。
 * - 目录/菜单/页面为容器；仅操作叶子节点可授权给角色。
 * - 用户主数据来自外部用户中心，本文件只提供模拟用户；平台仅保存角色-用户关联。
 * - 数据保存在 localStorage，键名 vehicle-system-permission-v1。
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'vehicle-system-permission-v1';
  const STORE_VERSION = 5;
  const SEED_TIME = '2026-12-10 09:00';

  const TYPE_LABELS = {
    directory: '目录',
    menu: '菜单',
    page: '页面',
    action: '操作'
  };

  // 演示用操作权限种子；未列出的页面仅生成“查看”操作。
  const ACTION_MAP = {
    'vehicle-register': [['create', '新增'], ['edit', '编辑'], ['delete', '删除'], ['export', '导出']],
    'asset-manage': [['dispatch', '调度'], ['toggle', '禁用/启用'], ['delete', '删除'], ['export', '导出']],
    'tag-manage': [['create', '新增'], ['edit', '编辑'], ['delete', '删除'], ['export', '导出']],
    'vehicle-model': [['create', '新增'], ['edit', '编辑'], ['delete', '删除']],
    'device-manage': [['create', '新增'], ['edit', '编辑'], ['bind', '维护绑定'], ['delete', '删除']],
    'sim-ledger': [['edit', '信息维护'], ['export', '导出']],
    'sim-traffic-detail': [['export', '导出']],
    'vehicle-traffic-detail': [['export', '导出']],
    'transfer-available': [['create', '新增调度'], ['export', '导出']],
    'transfer-apply': [['create', '新增'], ['edit', '编辑'], ['submit', '提交'], ['approve', '审批'], ['delete', '删除'], ['export', '导出']],
    'vehicle-monitor': [['playback', '轨迹回放'], ['export', '导出']],
    'vehicle-runtime': [['export', '导出']],
    'vehicle-fault': [['export', '导出']],
    'vehicle-fault-code': [['edit', '编辑'], ['batch', '批量更新'], ['download', '下载模板']],
    'vehicle-alert': [['export', '导出']],
    'vehicle-use-records': [['export', '导出']],
    'maintenance-plan': [['create', '新增'], ['edit', '编辑'], ['delete', '删除'], ['import', '导入']],
    'maintenance-task': [['cancel', '取消'], ['export', '导出']],
    'fuel-fee': [['create', '新增'], ['edit', '编辑'], ['delete', '删除'], ['export', '导出']],
    'water-fee': [['create', '新增'], ['edit', '编辑'], ['delete', '删除'], ['export', '导出']],
    'charge-fee': [['create', '新增'], ['edit', '编辑'], ['delete', '删除'], ['export', '导出']],
    'data-fee': [['export', '导出']],
    'vehicle-expense-ledger': [['export', '导出']],
    'role-manage': [['create', '新增角色'], ['edit', '编辑'], ['delete', '删除'], ['assignUser', '配置用户'], ['assignPermission', '配置权限']],
    'permission-tree': [['create', '新增'], ['edit', '编辑'], ['delete', '删除'], ['status', '启停'], ['sort', '排序'], ['sync', '同步菜单']]
  };

  const EXTERNAL_USERS = [
    { id: 'u001', name: '王建国', account: 'wangjianguo', department: '信息中心', status: '在职' },
    { id: 'u002', name: '李敏', account: 'limin', department: '运营中心', status: '在职' },
    { id: 'u003', name: '张伟', account: 'zhangwei', department: '运营中心', status: '在职' },
    { id: 'u004', name: '陈静', account: 'chenjing', department: '维保中心', status: '在职' },
    { id: 'u005', name: '刘洋', account: 'liuyang', department: '维保中心', status: '在职' },
    { id: 'u006', name: '赵磊', account: 'zhaolei', department: '财务中心', status: '在职' },
    { id: 'u007', name: '孙悦', account: 'sunyue', department: '数据中心', status: '在职' },
    { id: 'u008', name: '周涛', account: 'zhoutao', department: '运营中心', status: '在职' },
    { id: 'u009', name: '吴婷', account: 'wuting', department: '财务中心', status: '在职' },
    { id: 'u010', name: '郑凯', account: 'zhengkai', department: '项目部', status: '停用' },
    { id: 'u011', name: '冯雪', account: 'fengxue', department: '运营中心', status: '离职' },
    { id: 'u012', name: '何军', account: 'hejun', department: '信息中心', status: '在职' }
  ];

  const VIEW_PAGE_IDS = [
    'vehicle-register', 'asset-manage', 'tag-manage', 'vehicle-model', 'device-manage',
    'sim-ledger', 'sim-traffic-detail', 'vehicle-traffic-detail',
    'transfer-available', 'transfer-apply', 'vehicle-monitor', 'vehicle-runtime',
    'vehicle-fault', 'vehicle-fault-code', 'vehicle-alert', 'vehicle-use-records',
    'maintenance-plan', 'maintenance-periodic-config', 'maintenance-task',
    'fuel-fee', 'water-fee', 'charge-fee', 'data-fee', 'vehicle-expense-ledger',
    'role-manage', 'permission-tree'
  ];

  function makeId(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function nowText() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function getMenuConfig() {
    // common.js 使用顶层 const 声明 Common，不挂在 window 上；经典脚本共享全局词法环境。
    const shell = (typeof Common !== 'undefined' && Common) ? Common : window.Common;
    return shell && Array.isArray(shell.menuConfig) ? shell.menuConfig : [];
  }

  function accessibleGroups(module) {
    return module.groups.map((group, index) => {
      const items = group.items.filter(item => !item.disabled && !item.hidden && item.href);
      return { group, index, items };
    }).filter(entry => entry.items.length > 0);
  }

  function buildSeed() {
    const nodes = [];
    const menuConfig = getMenuConfig();
    menuConfig.forEach((module, moduleIndex) => {
      const groups = accessibleGroups(module);
      if (!groups.length) return;
      const moduleNode = {
        id: 'node-module-' + module.id,
        parentId: '',
        name: module.label,
        code: 'module:' + module.id,
        type: 'directory',
        route: '',
        sort: (moduleIndex + 1) * 100,
        status: 'enabled',
        source: 'system',
        remark: '',
        createdAt: SEED_TIME,
        updatedAt: SEED_TIME
      };
      nodes.push(moduleNode);
      groups.forEach(({ group, index: groupIndex, items }) => {
        const groupNode = {
          id: 'node-menu-' + module.id + '-' + groupIndex,
          parentId: moduleNode.id,
          name: group.label,
          code: 'menu:' + module.id + ':' + groupIndex,
          type: 'menu',
          route: '',
          sort: (groupIndex + 1) * 10,
          status: 'enabled',
          source: 'system',
          remark: '',
          createdAt: SEED_TIME,
          updatedAt: SEED_TIME
        };
        nodes.push(groupNode);
        items.forEach((item, itemIndex) => {
          const pageNode = {
            id: 'node-page-' + item.id,
            parentId: groupNode.id,
            name: item.label,
            code: 'page:' + item.id,
            type: 'page',
            route: item.href,
            sort: itemIndex + 1,
            status: 'enabled',
            source: 'system',
            remark: '',
            createdAt: SEED_TIME,
            updatedAt: SEED_TIME
          };
          nodes.push(pageNode);
          nodes.push({
            id: 'node-action-' + item.id + '-view',
            parentId: pageNode.id,
            name: '查看',
            code: 'action:' + item.id + ':view',
            type: 'action',
            route: '',
            sort: 0,
            status: 'enabled',
            source: 'system',
            remark: '页面默认访问权限',
            createdAt: SEED_TIME,
            updatedAt: SEED_TIME
          });
          (ACTION_MAP[item.id] || []).forEach(([key, name], actionIndex) => {
            nodes.push({
              id: 'node-action-' + item.id + '-' + key,
              parentId: pageNode.id,
              name,
              code: 'action:' + item.id + ':' + key,
              type: 'action',
              route: '',
              sort: (actionIndex + 1) * 10,
              status: 'enabled',
              source: 'custom',
              remark: '演示初始化操作权限',
              createdAt: SEED_TIME,
              updatedAt: SEED_TIME
            });
          });
        });
      });
    });

    const codeToId = new Map(nodes.map(node => [node.code, node.id]));
    const ids = codes => codes.map(code => codeToId.get(code)).filter(Boolean);

    const operationCodes = codes => codes.map(code => 'action:' + code);
    const viewCodes = () => VIEW_PAGE_IDS.map(id => 'action:' + id + ':view');

    const roleDefinitions = [
      {
        id: 'role-super',
        name: '超级管理员',
        code: 'SUPER_ADMIN',
        description: '系统内置角色，默认拥有全部功能权限，不可删除、停用或削减权限。',
        status: 'enabled',
        builtIn: true,
        allPermissions: true,
        permissionCodes: []
      },
      {
        id: 'role-perm',
        name: '权限管理员',
        code: 'PERM_ADMIN',
        description: '负责维护角色、角色用户关联和平台功能权限树。',
        status: 'enabled',
        builtIn: false,
        permissionCodes: operationCodes([
          'role-manage:view', 'role-manage:create', 'role-manage:edit', 'role-manage:delete', 'role-manage:assignUser', 'role-manage:assignPermission',
          'permission-tree:view', 'permission-tree:create', 'permission-tree:edit', 'permission-tree:delete', 'permission-tree:status', 'permission-tree:sort', 'permission-tree:sync'
        ])
      },
      {
        id: 'role-operation',
        name: '运营管理员',
        code: 'OPS_ADMIN',
        description: '负责车辆资产管理、调度、实时监管和车辆运营。',
        status: 'enabled',
        builtIn: false,
        permissionCodes: operationCodes([
          'asset-manage:view', 'asset-manage:dispatch', 'asset-manage:export',
          'transfer-available:view', 'transfer-available:create', 'transfer-available:export',
          'transfer-apply:view', 'transfer-apply:create', 'transfer-apply:edit', 'transfer-apply:submit', 'transfer-apply:approve', 'transfer-apply:export',
          'vehicle-monitor:view', 'vehicle-monitor:playback',
          'vehicle-runtime:view', 'vehicle-runtime:export',
          'vehicle-fault:view', 'vehicle-fault:export',
          'vehicle-alert:view', 'vehicle-alert:export',
          'vehicle-use-records:view', 'vehicle-use-records:export'
        ])
      },
      {
        id: 'role-maintenance',
        name: '维保管理员',
        code: 'MAINT_ADMIN',
        description: '负责周期运维检查标准、周期运维任务和故障码信息维护。',
        status: 'enabled',
        builtIn: false,
        permissionCodes: operationCodes([
          'vehicle-register:view',
          'device-manage:view',
          'vehicle-fault:view',
          'vehicle-fault-code:view', 'vehicle-fault-code:edit', 'vehicle-fault-code:batch', 'vehicle-fault-code:download',
          'maintenance-plan:view', 'maintenance-plan:create', 'maintenance-plan:edit', 'maintenance-plan:import',
          'maintenance-periodic-config:view',
          'maintenance-task:view', 'maintenance-task:cancel', 'maintenance-task:export'
        ])
      },
      {
        id: 'role-expense',
        name: '费用管理员',
        code: 'EXPENSE_ADMIN',
        description: '负责加油、加水、充电、流量和单车费用台账。',
        status: 'enabled',
        builtIn: false,
        permissionCodes: operationCodes([
          'asset-manage:view',
          'fuel-fee:view', 'fuel-fee:create', 'fuel-fee:edit', 'fuel-fee:export',
          'water-fee:view', 'water-fee:create', 'water-fee:edit', 'water-fee:export',
          'charge-fee:view', 'charge-fee:create', 'charge-fee:edit', 'charge-fee:export',
          'data-fee:view', 'data-fee:export',
          'vehicle-expense-ledger:view', 'vehicle-expense-ledger:export'
        ])
      },
      {
        id: 'role-viewer',
        name: '只读访客',
        code: 'VIEWER',
        description: '仅可查看主要业务页面，不可新增、编辑、删除或导出。',
        status: 'enabled',
        builtIn: false,
        permissionCodes: viewCodes()
      }
    ];

    const roles = roleDefinitions.map(def => {
      const role = Object.assign({}, def);
      role.permissionIds = ids(role.permissionCodes || []);
      delete role.permissionCodes;
      role.createdAt = SEED_TIME;
      role.updatedAt = SEED_TIME;
      return role;
    });

    return {
      version: STORE_VERSION,
      roles,
      nodes,
      roleUsers: {
        'role-super': ['u001', 'u012'],
        'role-perm': ['u012'],
        'role-operation': ['u002', 'u003', 'u008'],
        'role-maintenance': ['u004', 'u005'],
        'role-expense': ['u009'],
        'role-viewer': ['u003', 'u005', 'u006', 'u007', 'u009', 'u010', 'u011']
      },
      roleDepartments: {
        'role-super': [],
        'role-perm': ['信息中心'],
        'role-operation': ['运营中心'],
        'role-maintenance': ['维保中心'],
        'role-expense': ['财务中心'],
        'role-viewer': ['数据中心']
      }
    };
  }

  function defaultRoleDepartments(roles) {
    const seeded = {
      'role-perm': ['信息中心'],
      'role-operation': ['运营中心'],
      'role-maintenance': ['维保中心'],
      'role-expense': ['财务中心'],
      'role-viewer': ['数据中心']
    };
    const result = {};
    (roles || []).forEach(role => {
      result[role.id] = (seeded[role.id] || []).slice();
    });
    return result;
  }

  function migrateState(parsed) {
    if (!Array.isArray(parsed.nodes)) return false;
    let changed = false;
    // 2026-12-10：故障码维护页面更名为故障码信息维护，同步已持久化的系统页面节点名称。
    // 2026-12-16：运维模块三个页面及维保管理员角色描述更名，同步已持久化数据。
    const pageNameUpdates = {
      'page:vehicle-fault-code': '故障码信息维护',
      'page:maintenance-plan': '周期运维检查标准',
      'page:maintenance-periodic-config': '项目周期运维配置',
      'page:maintenance-task': '项目周期运维台账'
    };
    parsed.nodes.forEach(node => {
      if (node && pageNameUpdates[node.code] && node.name !== pageNameUpdates[node.code]) {
        node.name = pageNameUpdates[node.code];
        changed = true;
      }
    });
    const legacyRoleDescriptions = [
      '负责车辆维护计划、周期运维任务和故障码维护。',
      '负责车辆维护计划、周期运维任务和故障码信息维护。',
      '负责车辆运维计划、周期运维任务和故障码信息维护。'
    ];
    (parsed.roles || []).forEach(role => {
      if (role && legacyRoleDescriptions.includes(role.description)) {
        role.description = '负责周期运维检查标准、周期运维任务和故障码信息维护。';
        changed = true;
      }
    });
    return changed;
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.roles) && Array.isArray(parsed.nodes) && parsed.roleUsers) {
          if (!parsed.roleDepartments || typeof parsed.roleDepartments !== 'object') {
            parsed.roleDepartments = defaultRoleDepartments(parsed.roles);
          }
          if (parsed.version !== STORE_VERSION) {
            migrateState(parsed);
            parsed.version = STORE_VERSION;
            try {
              window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
            } catch (e) {
              // 忽略本地存储失败。
            }
          }
          return parsed;
        }
      }
    } catch (e) {
      // 本地存储不可用时退回内存种子数据。
    }
    const seed = buildSeed();
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    } catch (e) {
      // 忽略本地存储失败。
    }
    return seed;
  }

  let state = loadState();

  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // 忽略本地存储失败，当前会话仍可使用内存数据。
    }
  }

  function rawRole(id) {
    return state.roles.find(role => role.id === id) || null;
  }

  function rawNode(id) {
    return state.nodes.find(node => node.id === id) || null;
  }

  function getRoles() {
    return state.roles.map(role => Object.assign({}, role, { permissionIds: (role.permissionIds || []).slice() }));
  }

  function getRole(id) {
    const role = rawRole(id);
    return role ? Object.assign({}, role, { permissionIds: (role.permissionIds || []).slice() }) : null;
  }

  function getNodes() {
    return state.nodes.map(node => Object.assign({}, node));
  }

  function getNode(id) {
    const node = rawNode(id);
    return node ? Object.assign({}, node) : null;
  }

  function compareNodes(a, b) {
    const sortDiff = Number(a.sort || 0) - Number(b.sort || 0);
    if (sortDiff !== 0) return sortDiff;
    return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN');
  }

  function getChildren(parentId) {
    const pid = parentId || '';
    return state.nodes.filter(node => (node.parentId || '') === pid).sort(compareNodes);
  }

  function getDescendantIds(id) {
    const result = [];
    const stack = state.nodes.filter(node => node.parentId === id);
    while (stack.length) {
      const node = stack.pop();
      result.push(node.id);
      state.nodes.filter(child => child.parentId === node.id).forEach(child => stack.push(child));
    }
    return result;
  }

  function getAncestorIds(id) {
    const result = [];
    let node = rawNode(id);
    while (node && node.parentId) {
      result.push(node.parentId);
      node = rawNode(node.parentId);
    }
    return result;
  }

  function getNodeDepth(id) {
    if (!id) return 0;
    return getAncestorIds(id).length + 1;
  }

  function getSubtreeHeight(id) {
    const children = state.nodes.filter(node => node.parentId === id);
    if (!children.length) return 1;
    return 1 + Math.max.apply(null, children.map(child => getSubtreeHeight(child.id)));
  }

  function getOperationLeaves() {
    return state.nodes.filter(node => node.type === 'action');
  }

  function isAncestorEnabled(id) {
    return getAncestorIds(id).every(parentId => {
      const parent = rawNode(parentId);
      return parent && parent.status === 'enabled';
    });
  }

  function isNodeEffective(id) {
    const node = rawNode(id);
    return !!node && node.type === 'action' && node.status === 'enabled' && isAncestorEnabled(id);
  }

  function getEffectivelyDisabledActionIds() {
    return state.nodes.filter(node => node.type === 'action' && !isNodeEffective(node.id)).map(node => node.id);
  }

  function getRoleGrantedPermissionIds(roleId) {
    const role = rawRole(roleId);
    if (!role) return [];
    if (role.builtIn && role.allPermissions) return getOperationLeaves().map(node => node.id);
    const actionIds = new Set(getOperationLeaves().map(node => node.id));
    return (role.permissionIds || []).filter(id => actionIds.has(id));
  }

  function getRoleEffectivePermissionIds(roleId) {
    const role = rawRole(roleId);
    if (!role || role.status !== 'enabled') return [];
    const granted = (role.builtIn && role.allPermissions)
      ? getOperationLeaves().map(node => node.id)
      : (role.permissionIds || []);
    return granted.filter(isNodeEffective);
  }

  function getRolePermissionCount(roleId) {
    return getRoleEffectivePermissionIds(roleId).length;
  }

  function getDepartments() {
    const map = new Map();
    EXTERNAL_USERS.forEach(user => {
      const name = user.department || '未分配部门';
      if (!map.has(name)) map.set(name, { name, total: 0, active: 0 });
      const dept = map.get(name);
      dept.total += 1;
      if (user.status === '在职') dept.active += 1;
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  }

  function getDepartment(name) {
    return getDepartments().find(dept => dept.name === name) || null;
  }

  function getRoleDepartments(roleId) {
    const names = state.roleDepartments[roleId] || [];
    return names.map(name => getDepartment(name) || { name, total: 0, active: 0 });
  }

  function setRoleDepartments(roleId, names) {
    const role = rawRole(roleId);
    if (!role) return false;
    const valid = new Set(getDepartments().map(dept => dept.name));
    state.roleDepartments[roleId] = Array.from(new Set(names || [])).filter(name => valid.has(name));
    role.updatedAt = nowText();
    save();
    return true;
  }

  function getRoleEffectiveUserIds(roleId) {
    const ids = new Set(state.roleUsers[roleId] || []);
    const departments = new Set(state.roleDepartments[roleId] || []);
    EXTERNAL_USERS.forEach(user => {
      if (user.status === '在职' && departments.has(user.department)) ids.add(user.id);
    });
    return ids;
  }

  function getRoleUserCount(roleId) {
    return getRoleEffectiveUserIds(roleId).size;
  }

  function getRoleUsers(roleId) {
    const ids = state.roleUsers[roleId] || [];
    return ids.map(id => {
      const user = EXTERNAL_USERS.find(item => item.id === id);
      return user ? Object.assign({}, user) : { id, name: '未知用户', account: '—', department: '—', status: '离职' };
    });
  }

  function getUserRoles(userId) {
    const user = EXTERNAL_USERS.find(item => item.id === userId);
    return state.roles.filter(role => {
      if ((state.roleUsers[role.id] || []).indexOf(userId) > -1) return true;
      return !!(user && (state.roleDepartments[role.id] || []).indexOf(user.department) > -1);
    }).map(role => role.id);
  }

  function setRoleUsers(roleId, userIds) {
    const role = rawRole(roleId);
    if (!role) return false;
    const validIds = new Set(EXTERNAL_USERS.map(user => user.id));
    state.roleUsers[roleId] = Array.from(new Set(userIds || [])).filter(id => validIds.has(id));
    role.updatedAt = nowText();
    save();
    return true;
  }

  function setRolePermissions(roleId, permissionIds) {
    const role = rawRole(roleId);
    if (!role || (role.builtIn && role.allPermissions)) return false;
    const actionIds = new Set(getOperationLeaves().map(node => node.id));
    role.permissionIds = Array.from(new Set(permissionIds || [])).filter(id => actionIds.has(id));
    role.updatedAt = nowText();
    save();
    return true;
  }

  function addRole(data) {
    let code = 'ROLE_' + Date.now().toString(36).toUpperCase();
    let seq = 1;
    while (isRoleCodeTaken(code)) code = 'ROLE_' + Date.now().toString(36).toUpperCase() + '_' + seq++;
    const role = {
      id: makeId('role'),
      name: String(data.name || '').trim(),
      code,
      description: String(data.description || '').trim(),
      status: data.status === 'disabled' ? 'disabled' : 'enabled',
      builtIn: false,
      allPermissions: false,
      permissionIds: [],
      createdAt: nowText(),
      updatedAt: nowText()
    };
    state.roles.unshift(role);
    state.roleUsers[role.id] = [];
    state.roleDepartments[role.id] = [];
    save();
    return Object.assign({}, role, { permissionIds: [] });
  }

  function updateRole(id, data) {
    const role = rawRole(id);
    if (!role) return null;
    if (typeof data.name === 'string') role.name = data.name.trim();
    if (typeof data.description === 'string') role.description = data.description.trim();
    if (!role.builtIn && (data.status === 'enabled' || data.status === 'disabled')) role.status = data.status;
    role.updatedAt = nowText();
    save();
    return Object.assign({}, role, { permissionIds: (role.permissionIds || []).slice() });
  }

  function setRoleStatus(id, status) {
    const role = rawRole(id);
    if (!role || role.builtIn) return false;
    role.status = status === 'disabled' ? 'disabled' : 'enabled';
    role.updatedAt = nowText();
    save();
    return true;
  }

  function deleteRole(id) {
    const role = rawRole(id);
    if (!role || role.builtIn) return false;
    state.roles = state.roles.filter(item => item.id !== id);
    delete state.roleUsers[id];
    delete state.roleDepartments[id];
    save();
    return true;
  }

  function isRoleNameTaken(name, excludeId) {
    const target = String(name || '').trim().toLowerCase();
    return state.roles.some(role => role.id !== excludeId && String(role.name || '').trim().toLowerCase() === target);
  }

  function isRoleCodeTaken(code, excludeId) {
    const target = String(code || '').trim().toUpperCase();
    return state.roles.some(role => role.id !== excludeId && String(role.code || '').trim().toUpperCase() === target);
  }

  function isNodeNameTaken(parentId, name, excludeId) {
    const pid = parentId || '';
    const target = String(name || '').trim().toLowerCase();
    return state.nodes.some(node => node.id !== excludeId && (node.parentId || '') === pid && String(node.name || '').trim().toLowerCase() === target);
  }

  function isNodeCodeTaken(code, excludeId) {
    const target = String(code || '').trim().toLowerCase();
    return state.nodes.some(node => node.id !== excludeId && String(node.code || '').trim().toLowerCase() === target);
  }

  function validateNewNodeParent(parentId) {
    if (!parentId) return { ok: true };
    const parent = rawNode(parentId);
    if (!parent) return { ok: false, message: '上级节点不存在' };
    if (parent.type === 'action') return { ok: false, message: '操作节点不能包含子节点' };
    if (getNodeDepth(parentId) + 1 > 5) return { ok: false, message: '权限树最多支持5级' };
    return { ok: true };
  }

  function validateNodeParent(nodeId, parentId) {
    if (!parentId) return { ok: true };
    const parent = rawNode(parentId);
    if (!parent) return { ok: false, message: '上级节点不存在' };
    if (parent.type === 'action') return { ok: false, message: '操作节点不能包含子节点' };
    if (parentId === nodeId) return { ok: false, message: '不能选择自身作为上级节点' };
    if (getDescendantIds(nodeId).indexOf(parentId) > -1) return { ok: false, message: '不能移动到自身子节点下' };
    if (getNodeDepth(parentId) + getSubtreeHeight(nodeId) > 5) return { ok: false, message: '权限树最多支持5级' };
    return { ok: true };
  }

  function getEligibleParents(nodeId) {
    return state.nodes
      .filter(node => node.type !== 'action')
      .filter(node => node.id !== nodeId && getDescendantIds(nodeId).indexOf(node.id) === -1)
      .filter(node => validateNodeParent(nodeId, node.id).ok)
      .sort((a, b) => {
        const depthDiff = getNodeDepth(a.id) - getNodeDepth(b.id);
        if (depthDiff !== 0) return depthDiff;
        return compareNodes(a, b);
      });
  }

  function addNode(data) {
    const timestamp = nowText();
    const node = {
      id: makeId('node'),
      parentId: data.parentId || '',
      name: String(data.name || '').trim(),
      code: String(data.code || '').trim(),
      type: data.type,
      route: String(data.route || '').trim(),
      sort: Math.max(0, parseInt(data.sort, 10) || 0),
      status: data.status === 'disabled' ? 'disabled' : 'enabled',
      source: 'custom',
      remark: String(data.remark || '').trim(),
      createdAt: timestamp,
      updatedAt: timestamp
    };
    state.nodes.push(node);
    let viewNode = null;
    if (node.type === 'menu' || node.type === 'page') {
      const base = node.code.indexOf('page:') === 0
        ? node.code.replace(/^page:/, 'action:')
        : (node.code.indexOf('menu:') === 0 ? node.code.replace(/^menu:/, 'action:') : 'action:' + node.code);
      let code = base + ':view';
      let suffix = 2;
      while (state.nodes.some(item => item.code === code)) {
        code = base + ':view' + suffix;
        suffix += 1;
      }
      viewNode = {
        id: makeId('node'),
        parentId: node.id,
        name: '查看',
        code,
        type: 'action',
        route: '',
        sort: 0,
        status: 'enabled',
        source: 'custom',
        remark: '新建菜单或页面自动生成',
        createdAt: timestamp,
        updatedAt: timestamp
      };
      state.nodes.push(viewNode);
    }
    save();
    return { node: Object.assign({}, node), viewNode: viewNode ? Object.assign({}, viewNode) : null };
  }

  function setDescendantsStatus(id, status) {
    const timestamp = nowText();
    getDescendantIds(id).forEach(descendantId => {
      const descendant = rawNode(descendantId);
      if (descendant) {
        descendant.status = status;
        descendant.updatedAt = timestamp;
      }
    });
  }

  function updateNode(id, data) {
    const node = rawNode(id);
    if (!node) return null;
    if (typeof data.name === 'string') node.name = data.name.trim();
    if (data.parentId !== undefined) node.parentId = data.parentId || '';
    if (data.route !== undefined) node.route = String(data.route || '').trim();
    if (data.sort !== undefined) node.sort = Math.max(0, parseInt(data.sort, 10) || 0);
    if (data.remark !== undefined) node.remark = String(data.remark || '').trim();
    if (data.status === 'enabled' || data.status === 'disabled') {
      node.status = data.status;
      if (data.status === 'disabled') setDescendantsStatus(node.id, 'disabled');
    }
    node.updatedAt = nowText();
    save();
    return Object.assign({}, node);
  }

  function setNodeStatus(id, status) {
    const node = rawNode(id);
    if (!node) return false;
    node.status = status === 'disabled' ? 'disabled' : 'enabled';
    node.updatedAt = nowText();
    if (node.status === 'disabled') setDescendantsStatus(node.id, 'disabled');
    save();
    return true;
  }

  function canDeleteNode(id) {
    const node = rawNode(id);
    if (!node) return { ok: false, message: '权限节点不存在' };
    const children = state.nodes.filter(item => item.parentId === id);
    if (children.length) return { ok: false, message: '该节点存在子节点，请先处理子节点', childCount: children.length };
    const roleCount = getNodeRoleCount(id);
    if (roleCount > 0) return { ok: false, message: '该权限已被 ' + roleCount + ' 个角色引用，请先移除角色授权', roleCount };
    return { ok: true, roleCount: 0 };
  }

  function deleteNode(id) {
    const node = rawNode(id);
    if (!node) return false;
    const removeIds = new Set([id].concat(getDescendantIds(id)));
    state.nodes = state.nodes.filter(item => !removeIds.has(item.id));
    state.roles.forEach(role => {
      role.permissionIds = (role.permissionIds || []).filter(permissionId => !removeIds.has(permissionId));
    });
    save();
    return true;
  }

  function moveNodeSort(id, direction) {
    const node = rawNode(id);
    if (!node) return false;
    const siblings = state.nodes.filter(item => (item.parentId || '') === (node.parentId || '')).sort(compareNodes);
    const index = siblings.findIndex(item => item.id === id);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= siblings.length) return false;
    const reordered = siblings.slice();
    const temp = reordered[index];
    reordered[index] = reordered[targetIndex];
    reordered[targetIndex] = temp;
    const timestamp = nowText();
    reordered.forEach((item, order) => {
      item.sort = order;
      item.updatedAt = timestamp;
    });
    save();
    return true;
  }

  function getNodeRoleCount(nodeId) {
    const node = rawNode(nodeId);
    if (!node) return 0;
    const targetIds = new Set([nodeId].concat(node.type === 'action' ? [] : getDescendantIds(nodeId)));
    let count = 0;
    state.roles.forEach(role => {
      if (role.builtIn && role.allPermissions) return;
      if ((role.permissionIds || []).some(permissionId => targetIds.has(permissionId))) count += 1;
    });
    return count;
  }

  function getExternalUsers() {
    return EXTERNAL_USERS.map(user => Object.assign({}, user));
  }

  function getExternalUser(id) {
    const user = EXTERNAL_USERS.find(item => item.id === id);
    return user ? Object.assign({}, user) : null;
  }

  function searchExternalUsers(options) {
    const opts = options || {};
    const keyword = String(opts.keyword || '').trim().toLowerCase();
    const status = opts.status || '';
    return EXTERNAL_USERS
      .filter(user => !status || user.status === status)
      .filter(user => {
        if (!keyword) return true;
        return [user.name, user.account, user.department].some(value => String(value || '').toLowerCase().indexOf(keyword) > -1);
      })
      .map(user => Object.assign({}, user));
  }

  function syncFromMenu() {
    const menuConfig = getMenuConfig();
    const existing = new Set(state.nodes.map(node => node.code));
    const timestamp = nowText();
    let added = 0;
    function ensure(node) {
      if (existing.has(node.code)) return;
      state.nodes.push(Object.assign({
        id: makeId('node'),
        createdAt: timestamp,
        updatedAt: timestamp,
        source: 'system',
        remark: ''
      }, node));
      existing.add(node.code);
      added += 1;
    }
    menuConfig.forEach((module, moduleIndex) => {
      const groups = accessibleGroups(module);
      if (!groups.length) return;
      const moduleCode = 'module:' + module.id;
      ensure({
        parentId: '', name: module.label, code: moduleCode, type: 'directory', route: '',
        sort: (moduleIndex + 1) * 100, status: 'enabled'
      });
      const moduleNode = state.nodes.find(node => node.code === moduleCode);
      groups.forEach(({ group, index: groupIndex, items }) => {
        const groupCode = 'menu:' + module.id + ':' + groupIndex;
        ensure({
          parentId: moduleNode.id, name: group.label, code: groupCode, type: 'menu', route: '',
          sort: (groupIndex + 1) * 10, status: 'enabled'
        });
        const groupNode = state.nodes.find(node => node.code === groupCode);
        items.forEach((item, itemIndex) => {
          const pageCode = 'page:' + item.id;
          ensure({
            parentId: groupNode.id, name: item.label, code: pageCode, type: 'page', route: item.href,
            sort: itemIndex + 1, status: 'enabled'
          });
          const pageNode = state.nodes.find(node => node.code === pageCode);
          ensure({
            parentId: pageNode.id, name: '查看', code: 'action:' + item.id + ':view', type: 'action', route: '',
            sort: 0, status: 'enabled', remark: '页面默认访问权限'
          });
        });
      });
    });
    if (added > 0) save();
    return { added };
  }

  window.PermissionStore = {
    TYPE_LABELS,
    STORAGE_KEY,
    getRoles,
    getRole,
    getNodes,
    getNode,
    getChildren,
    getDescendantIds,
    getAncestorIds,
    getNodeDepth,
    getSubtreeHeight,
    getOperationLeaves,
    isAncestorEnabled,
    isNodeEffective,
    getEffectivelyDisabledActionIds,
    getRoleGrantedPermissionIds,
    getRoleEffectivePermissionIds,
    getRolePermissionCount,
    getRoleUserCount,
    getRoleUsers,
    getRoleDepartments,
    setRoleDepartments,
    getRoleEffectiveUserIds,
    getDepartments,
    getDepartment,
    getUserRoles,
    setRoleUsers,
    setRolePermissions,
    addRole,
    updateRole,
    setRoleStatus,
    deleteRole,
    isRoleNameTaken,
    isRoleCodeTaken,
    isNodeNameTaken,
    isNodeCodeTaken,
    validateNewNodeParent,
    validateNodeParent,
    getEligibleParents,
    addNode,
    updateNode,
    setNodeStatus,
    canDeleteNode,
    deleteNode,
    moveNodeSort,
    getNodeRoleCount,
    getExternalUsers,
    getExternalUser,
    searchExternalUsers,
    syncFromMenu
  };
})();