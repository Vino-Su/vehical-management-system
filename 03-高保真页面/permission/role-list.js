/* 角色管理 - 左侧角色列表，右侧用户（人员/部门）与权限配置 */
Common.initLayout({ basePath: '../', sidebarId: 'sidebar', activeMenuId: 'role-manage', headerId: 'header' });

const PermissionStore = window.PermissionStore;
const esc = value => String(value == null ? '' : value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

let filteredRoles = [];
let selectedRoleId = null;
let activeTab = 'users';
let editingRoleId = null;

// 用户配置草稿：直接关联人员 + 关联部门
let savedUserIds = new Set();
let pendingUserIds = new Set();
let savedDepartments = new Set();
let pendingDepartments = new Set();

// 权限配置草稿
let permissionTree = null;
let savedPermissionIds = new Set();
let collapsedPermissionNodes = new Set();

// 人员 / 部门选择弹窗草稿
let pickerUserIds = new Set();
let pickerDepartmentNames = new Set();

function roleOf(roleId) {
  return roleId ? PermissionStore.getRole(roleId) : null;
}

function sameSet(a, b) {
  if (a.size !== b.size) return false;
  for (const item of a) if (!b.has(item)) return false;
  return true;
}

function statusTag(status) {
  return status === 'enabled'
    ? '<span class="tag tag-green">启用</span>'
    : '<span class="tag tag-default">停用</span>';
}

function userStatusTag(status) {
  const map = { '在职': 'tag-green', '停用': 'tag-default', '离职': 'tag-red' };
  return '<span class="tag ' + (map[status] || 'tag-default') + '">' + esc(status || '未知') + '</span>';
}

// ===== 左侧角色列表 =====
function renderRoleList() {
  filteredRoles = PermissionStore.getRoles();
  document.getElementById('roleTotal').textContent = '共 ' + filteredRoles.length + ' 个角色';
  const list = document.getElementById('roleList');
  list.innerHTML = filteredRoles.length ? filteredRoles.map(role => {
    const active = role.id === selectedRoleId;
    const meta = (role.builtIn ? '内置 · ' : '') +
      '关联用户 ' + PermissionStore.getRoleUserCount(role.id) +
      ' · 有效权限 ' + PermissionStore.getRolePermissionCount(role.id);
    return '<button class="master-card' + (active ? ' active' : '') + '" type="button" data-role-id="' + esc(role.id) + '">' +
        '<span class="card-top"><span class="card-primary" title="' + esc(role.name) + '">' + esc(role.name) + '</span>' + statusTag(role.status) + '</span>' +
        '<span class="card-meta">' + esc(meta) + '</span>' +
      '</button>';
  }).join('') : '<div class="empty-state"><strong>暂无角色</strong>可点击上方按钮新增角色</div>';
}

function selectRole(roleId) {
  if (!roleId || roleId === selectedRoleId) return;
  if (!roleOf(roleId)) return;
  guardUnsaved(() => applySelection(roleId, activeTab));
}

// ===== 选中角色与草稿 =====
function resetUserDraft() {
  const users = selectedRoleId ? PermissionStore.getRoleUsers(selectedRoleId) : [];
  const departments = selectedRoleId ? PermissionStore.getRoleDepartments(selectedRoleId) : [];
  savedUserIds = new Set(users.map(user => user.id));
  pendingUserIds = new Set(savedUserIds);
  savedDepartments = new Set(departments.map(dept => dept.name));
  pendingDepartments = new Set(savedDepartments);
}

function resetPermissionDraft() {
  savedPermissionIds = new Set(selectedRoleId ? PermissionStore.getRoleGrantedPermissionIds(selectedRoleId) : []);
  permissionTree = null;
  collapsedPermissionNodes = new Set();
  const host = document.getElementById('permissionTreeHost');
  if (host) host.innerHTML = '';
}

function applySelection(roleId, tab) {
  selectedRoleId = roleId || null;
  if (tab === 'users' || tab === 'permissions') activeTab = tab;
  resetUserDraft();
  resetPermissionDraft();
  renderRoleList();
  renderDetail();
}

function isUserDirty() {
  return !sameSet(pendingUserIds, savedUserIds) || !sameSet(pendingDepartments, savedDepartments);
}

function isPermissionDirty() {
  if (!permissionTree) return false;
  return !sameSet(new Set(permissionTree.getCheckedIds()), savedPermissionIds);
}

function isDirty() {
  if (!selectedRoleId) return false;
  return activeTab === 'users' ? isUserDirty() : isPermissionDirty();
}

function guardUnsaved(action) {
  if (!isDirty()) {
    action();
    return;
  }
  Common.confirm({
    title: '放弃未保存的修改？',
    content: '当前' + (activeTab === 'users' ? '用户配置' : '权限配置') + '尚未保存，切换后将丢失本次修改。',
    okText: '放弃修改',
    danger: true,
    onOk: action
  });
}

// ===== 右侧详情 =====
function renderDetail() {
  const role = roleOf(selectedRoleId);
  const body = document.getElementById('roleDetailBody');
  const empty = document.getElementById('roleEmpty');
  if (!role) {
    selectedRoleId = null;
    body.hidden = true;
    empty.hidden = false;
    permissionTree = null;
    return;
  }
  body.hidden = false;
  empty.hidden = true;
  updateDetailHeader(role);
  updateTabs();

  if (activeTab === 'users') {
    permissionTree = null;
    document.getElementById('permissionTreeHost').innerHTML = '';
    renderUsersPanel(role);
  } else {
    renderPermissionsPanel(role);
  }
}

function updateDetailHeader(role) {
  document.getElementById('detailRoleName').textContent = role.name;
  document.getElementById('detailRoleTags').innerHTML =
    statusTag(role.status) + (role.builtIn ? '<span class="tag tag-purple">内置</span>' : '');

  const stats = document.getElementById('detailRoleStats');
  stats.textContent =
    '关联用户 ' + PermissionStore.getRoleUserCount(role.id) + ' 人' +
    ' · 有效权限 ' + PermissionStore.getRolePermissionCount(role.id) + ' 项' +
    ' · 更新于 ' + (role.updatedAt || role.createdAt || '—');
  stats.title = '关联用户数含关联部门在职成员';

  const builtIn = !!role.builtIn;
  const toggleBtn = document.getElementById('toggleRoleBtn');
  toggleBtn.hidden = builtIn;
  toggleBtn.textContent = role.status === 'enabled' ? '停用' : '启用';
  document.getElementById('deleteRoleBtn').hidden = builtIn;
}

function updateTabs() {
  document.querySelectorAll('.role-tab').forEach(btn => {
    const on = btn.dataset.tab === activeTab;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  document.getElementById('panelUsers').hidden = activeTab !== 'users';
  document.getElementById('panelPermissions').hidden = activeTab !== 'permissions';
}

function switchTab(tab) {
  if (tab !== 'users' && tab !== 'permissions') return;
  if (!selectedRoleId || tab === activeTab) return;
  guardUnsaved(() => {
    if (activeTab === 'users') {
      pendingUserIds = new Set(savedUserIds);
      pendingDepartments = new Set(savedDepartments);
    }
    activeTab = tab;
    renderDetail();
  });
}

// ===== 用户配置：人员 / 部门 =====
function renderUsersPanel(role) {
  renderUserStatusNote(role);
  const disabled = !role || role.status === 'disabled';
  document.getElementById('addUserBtn').disabled = disabled;
  document.getElementById('addDeptBtn').disabled = disabled;
  renderUserAssocList();
  renderDeptAssocList();
  updateUserAssocSummary();
}

function renderUserStatusNote(role) {
  document.getElementById('userStatusNote').innerHTML = role && role.status === 'disabled'
    ? '<div class="perm-modal-note is-warning">角色已停用：可移除已有人员或部门关联，不允许新增关联。</div>'
    : '';
}

function renderUserAssocList() {
  const users = Array.from(pendingUserIds)
    .map(id => PermissionStore.getExternalUser(id))
    .filter(Boolean)
    .sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN'));
  document.getElementById('userAssocCount').textContent = users.length;
  const list = document.getElementById('userAssocList');
  list.innerHTML = users.length ? users.map(user =>
    '<div class="role-assoc-row">' +
      '<div class="role-assoc-info">' +
        '<div class="role-assoc-name-line"><span class="role-assoc-name" title="' + esc(user.name) + '">' + esc(user.name) + '</span>' + userStatusTag(user.status) + '</div>' +
        '<div class="role-assoc-meta" title="' + esc(user.account) + ' · ' + esc(user.department) + '">' + esc(user.account) + ' · ' + esc(user.department) + '</div>' +
      '</div>' +
      '<button class="role-assoc-remove" type="button" title="移除 ' + esc(user.name) + '" onclick="removePendingUser(\'' + user.id + '\')">×</button>' +
    '</div>'
  ).join('') : '<div class="role-assoc-empty">暂未关联人员</div>';
}

function renderDeptAssocList() {
  const departments = Array.from(pendingDepartments)
    .map(name => PermissionStore.getDepartment(name) || { name, total: 0, active: 0 })
    .sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN'));
  document.getElementById('deptAssocCount').textContent = departments.length;
  const list = document.getElementById('deptAssocList');
  list.innerHTML = departments.length ? departments.map(dept =>
    '<div class="role-assoc-row">' +
      '<div class="role-assoc-info">' +
        '<div class="role-assoc-name-line"><span class="role-assoc-name" title="' + esc(dept.name) + '">' + esc(dept.name) + '</span></div>' +
        '<div class="role-assoc-meta">在职 ' + dept.active + ' 人 · 共 ' + dept.total + ' 人</div>' +
      '</div>' +
      '<button class="role-assoc-remove" type="button" title="移除 ' + esc(dept.name) + '" onclick="removePendingDepartment(\'' + esc(dept.name) + '\')">×</button>' +
    '</div>'
  ).join('') : '<div class="role-assoc-empty">暂未关联部门</div>';
}

function updateUserAssocSummary() {
  document.getElementById('userAssocSummary').textContent =
    '人员 ' + pendingUserIds.size + ' 人 · 部门 ' + pendingDepartments.size + ' 个';
}

function removePendingUser(userId) {
  pendingUserIds.delete(userId);
  renderUserAssocList();
  updateUserAssocSummary();
}

function removePendingDepartment(name) {
  pendingDepartments.delete(name);
  renderDeptAssocList();
  updateUserAssocSummary();
}

function saveRoleUsers() {
  const role = roleOf(selectedRoleId);
  if (!role) {
    Common.showToast('角色不存在或已删除', 'error');
    renderRoleList();
    renderDetail();
    return;
  }
  const originalUsers = new Set(PermissionStore.getRoleUsers(selectedRoleId).map(user => user.id));
  const originalDepartments = new Set(PermissionStore.getRoleDepartments(selectedRoleId).map(dept => dept.name));

  if (role.status === 'disabled') {
    const addedUsers = Array.from(pendingUserIds).filter(id => !originalUsers.has(id));
    const addedDepartments = Array.from(pendingDepartments).filter(name => !originalDepartments.has(name));
    if (addedUsers.length || addedDepartments.length) {
      Common.showToast('角色已停用，不允许新增人员或部门关联', 'error');
      return;
    }
  }

  const invalid = Array.from(pendingUserIds)
    .map(id => PermissionStore.getExternalUser(id))
    .filter(user => user && user.status !== '在职' && !originalUsers.has(user.id));
  if (invalid.length) {
    Common.showToast('用户「' + invalid[0].name + '」状态已变化，请移除后再保存', 'error');
    return;
  }

  PermissionStore.setRoleUsers(selectedRoleId, Array.from(pendingUserIds));
  PermissionStore.setRoleDepartments(selectedRoleId, Array.from(pendingDepartments));
  savedUserIds = new Set(pendingUserIds);
  savedDepartments = new Set(pendingDepartments);
  renderRoleList();
  updateDetailHeader(role);
  renderUserAssocList();
  renderDeptAssocList();
  updateUserAssocSummary();
  Common.showToast('用户配置已保存', 'success');
}

// ===== 添加人员弹窗 =====
function openUserPicker() {
  const role = roleOf(selectedRoleId);
  if (!role) return;
  if (role.status === 'disabled') {
    Common.showToast('角色已停用，不允许新增人员关联', 'warning');
    return;
  }
  pickerUserIds = new Set();
  document.getElementById('pickerUserKeyword').value = '';
  renderPickerUsers();
  renderPickerUserChips();
  Common.openModal('userPickerModal');
}

function pickerUserResults() {
  const keyword = document.getElementById('pickerUserKeyword').value.trim();
  if (!keyword) return [];
  return PermissionStore.searchExternalUsers({ keyword: keyword, status: '在职' })
    .filter(user => !pendingUserIds.has(user.id));
}

function renderPickerUsers() {
  const keyword = document.getElementById('pickerUserKeyword').value.trim();
  const resultEl = document.getElementById('pickerUserResult');
  document.getElementById('pickerUserTip').hidden = !!keyword;

  if (!keyword) {
    resultEl.innerHTML = '<div class="role-picker-empty">输入姓名、账号或部门关键字后显示匹配人员</div>';
    document.getElementById('pickerUserCount').textContent = '';
    return;
  }

  const results = pickerUserResults();
  resultEl.innerHTML = results.length ? results.map(user =>
    '<label class="role-picker-row">' +
      '<input type="checkbox"' + (pickerUserIds.has(user.id) ? ' checked' : '') + ' onchange="togglePickerUser(\'' + user.id + '\',this.checked)">' +
      '<span class="role-picker-main">' + esc(user.name) + '</span>' +
      '<span class="role-picker-meta">' + esc(user.account) + ' · ' + esc(user.department) + '</span>' +
      userStatusTag(user.status) +
    '</label>'
  ).join('') : '<div class="role-picker-empty">未找到匹配的在职人员</div>';
  document.getElementById('pickerUserCount').textContent = '匹配 ' + results.length + ' 人';
}

function togglePickerUser(userId, checked) {
  if (checked) pickerUserIds.add(userId);
  else pickerUserIds.delete(userId);
  renderPickerUserChips();
}

function renderPickerUserChips() {
  const users = Array.from(pickerUserIds).map(id => PermissionStore.getExternalUser(id)).filter(Boolean);
  document.getElementById('pickerUserSelected').innerHTML = users.length
    ? users.map(user => '<span class="perm-user-chip">' + esc(user.name) +
        '<button type="button" title="移除" onclick="removePickerUser(\'' + user.id + '\')">×</button></span>').join('')
    : '<span class="perm-selected-empty">暂未选择人员</span>';
  document.getElementById('pickerUserSelectedCount').textContent = '已选 ' + users.length + ' 人';
}

function removePickerUser(userId) {
  pickerUserIds.delete(userId);
  renderPickerUsers();
  renderPickerUserChips();
}

function searchPickerUsers() {
  renderPickerUsers();
}

function confirmPickerUsers() {
  if (!pickerUserIds.size) {
    Common.showToast('请先选择要添加的人员', 'warning');
    return;
  }
  const count = pickerUserIds.size;
  pickerUserIds.forEach(id => pendingUserIds.add(id));
  Common.closeModal('userPickerModal');
  renderUserAssocList();
  updateUserAssocSummary();
  Common.showToast('已添加 ' + count + ' 人，保存后生效', 'success');
}

// ===== 添加部门弹窗 =====
function openDeptPicker() {
  const role = roleOf(selectedRoleId);
  if (!role) return;
  if (role.status === 'disabled') {
    Common.showToast('角色已停用，不允许新增部门关联', 'warning');
    return;
  }
  pickerDepartmentNames = new Set();
  document.getElementById('pickerDeptKeyword').value = '';
  renderPickerDepartments();
  Common.openModal('deptPickerModal');
}

function renderPickerDepartments() {
  const keyword = document.getElementById('pickerDeptKeyword').value.trim().toLowerCase();
  const departments = PermissionStore.getDepartments()
    .filter(dept => !pendingDepartments.has(dept.name))
    .filter(dept => !keyword || dept.name.toLowerCase().indexOf(keyword) > -1);

  document.getElementById('pickerDeptResult').innerHTML = departments.length ? departments.map(dept =>
    '<label class="role-picker-row">' +
      '<input type="checkbox"' + (pickerDepartmentNames.has(dept.name) ? ' checked' : '') +
        ' onchange="togglePickerDepartment(\'' + esc(dept.name) + '\',this.checked)">' +
      '<span class="role-picker-main">' + esc(dept.name) + '</span>' +
      '<span class="role-picker-meta">在职 ' + dept.active + ' 人 · 共 ' + dept.total + ' 人</span>' +
    '</label>'
  ).join('') : '<div class="role-picker-empty">' + (keyword ? '未找到匹配部门' : '暂无可添加部门') + '</div>';
  document.getElementById('pickerDeptCount').textContent = '共 ' + departments.length + ' 个部门';
  document.getElementById('pickerDeptSelectedCount').textContent = '已选 ' + pickerDepartmentNames.size + ' 个部门';
}

function togglePickerDepartment(name, checked) {
  if (checked) pickerDepartmentNames.add(name);
  else pickerDepartmentNames.delete(name);
  document.getElementById('pickerDeptSelectedCount').textContent = '已选 ' + pickerDepartmentNames.size + ' 个部门';
}

function confirmPickerDepartments() {
  if (!pickerDepartmentNames.size) {
    Common.showToast('请先选择要添加的部门', 'warning');
    return;
  }
  const count = pickerDepartmentNames.size;
  pickerDepartmentNames.forEach(name => pendingDepartments.add(name));
  Common.closeModal('deptPickerModal');
  renderDeptAssocList();
  updateUserAssocSummary();
  Common.showToast('已添加 ' + count + ' 个部门，保存后生效', 'success');
}

// ===== 权限配置 =====
function renderPermissionsPanel(role) {
  const readonly = !!(role.builtIn && role.allPermissions);
  renderPermissionStatusNote(role);

  permissionTree = new window.PermissionTree({
    container: document.getElementById('permissionTreeHost'),
    mode: 'assign',
    store: PermissionStore,
    checkedIds: Array.from(savedPermissionIds),
    readonly: readonly,
    readonlyTip: readonly ? '内置超级管理员自动拥有全部当前及未来权限，不可删减。' : '',
    showSelectedSummary: false,
    onChange: function () {
      updatePermissionFooter();
      renderSelectedPermissions();
    }
  });

  document.getElementById('permissionSaveBtn').hidden = readonly;
  updatePermissionFooter();
  renderSelectedPermissions();
}

function selectedPermissionTree() {
  const checked = permissionTree ? permissionTree.getCheckedIds() : [];
  const entries = new Map();

  function ensure(id) {
    if (entries.has(id)) return entries.get(id);
    const node = PermissionStore.getNode(id);
    if (!node) return null;
    const entry = {
      id: node.id,
      name: node.name,
      type: node.type,
      status: node.status,
      sort: Number(node.sort || 0),
      children: [],
      count: 0
    };
    entries.set(id, entry);
    if (node.parentId) {
      const parent = ensure(node.parentId);
      if (parent) parent.children.push(entry);
    }
    return entry;
  }

  checked.forEach(id => {
    const node = PermissionStore.getNode(id);
    if (node && node.type === 'action') ensure(id);
  });

  const roots = Array.from(entries.values()).filter(entry => {
    const node = PermissionStore.getNode(entry.id);
    return node && !node.parentId;
  });

  function sortTree(nodes) {
    nodes.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'zh-CN'));
    nodes.forEach(entry => sortTree(entry.children));
  }
  function countLeaves(entry) {
    if (entry.type === 'action') {
      entry.count = 1;
      return 1;
    }
    entry.count = entry.children.reduce((sum, child) => sum + countLeaves(child), 0);
    return entry.count;
  }

  sortTree(roots);
  roots.forEach(countLeaves);
  return roots;
}

function renderSelectedPermissionNode(entry, depth, readonly) {
  const padding = 8 + depth * 18;
  if (entry.type === 'action') {
    const checkClass = 'ptree-check is-checked role-perm-tree-check' + (readonly ? ' is-disabled is-readonly' : '');
    const checkAttr = readonly ? ' title="内置超级管理员权限只读"' :
      ' role="checkbox" tabindex="0" aria-checked="true" title="取消勾选并移除该权限" data-perm-uncheck="' + esc(entry.id) + '"';
    return '<div class="role-perm-tree-row is-action" role="button" tabindex="0" data-perm-id="' + esc(entry.id) +
        '" title="定位到左侧权限树" style="padding-left:' + padding + 'px">' +
        '<span class="role-perm-caret is-leaf">▶</span>' +
        '<span class="' + checkClass + '"' + checkAttr + '></span>' +
        '<span class="role-perm-tree-name" title="' + esc(entry.name) + '">' + esc(entry.name) + '</span>' +
        (entry.status === 'disabled' ? '<span class="role-perm-item-flag">已停用</span>' : '') +
        (readonly ? '' : '<button class="role-perm-item-delete" type="button" data-perm-remove="' + esc(entry.id) + '" title="删除该权限">删除</button>') +
      '</div>';
  }

  const collapsed = collapsedPermissionNodes.has(entry.id);
  const typeClass = entry.type === 'directory' ? ' is-module' : '';
  return '<div class="role-perm-tree-row is-group' + typeClass + (collapsed ? ' is-collapsed' : '') +
      '" role="button" tabindex="0" data-perm-toggle="' + esc(entry.id) + '"' +
      ' aria-expanded="' + (collapsed ? 'false' : 'true') + '" style="padding-left:' + padding + 'px">' +
      '<span class="role-perm-caret">▶</span>' +
      '<span class="role-perm-tree-name" title="' + esc(entry.name) + '">' + esc(entry.name) + '</span>' +
      '<span class="role-perm-tree-count">' + entry.count + '</span>' +
    '</div>' +
    '<div class="role-perm-tree-children" data-perm-children="' + esc(entry.id) + '"' + (collapsed ? ' hidden' : '') + '>' +
      entry.children.map(child => renderSelectedPermissionNode(child, depth + 1, readonly)).join('') +
    '</div>';
}

function renderSelectedPermissions() {
  const role = roleOf(selectedRoleId);
  const readonly = !!(role && role.builtIn && role.allPermissions);
  const checkedCount = permissionTree ? permissionTree.getCheckedIds().length : 0;
  const total = PermissionStore.getOperationLeaves().length;

  document.getElementById('selectedPermCount').textContent = checkedCount;
  document.getElementById('selectedPermTotal').textContent =
    '共 ' + total + ' 项操作权限' + (readonly ? ' · 只读' : '');

  const roots = selectedPermissionTree();
  const list = document.getElementById('selectedPermList');
  if (!roots.length) {
    list.innerHTML = '<div class="role-perm-selected-empty">暂无已选权限<span>在左侧权限树中勾选操作节点</span></div>';
    return;
  }

  list.innerHTML = roots.map(entry => renderSelectedPermissionNode(entry, 0, readonly)).join('');
}

function toggleSelectedPermissionGroup(row) {
  if (!row) return;
  const children = row.nextElementSibling;
  if (!children || !children.hasAttribute('data-perm-children')) return;
  const collapsed = row.classList.toggle('is-collapsed');
  row.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  children.hidden = collapsed;
  const id = row.getAttribute('data-perm-toggle');
  if (!id) return;
  if (collapsed) collapsedPermissionNodes.add(id);
  else collapsedPermissionNodes.delete(id);
}

function locatePermissionNode(id) {
  if (permissionTree) permissionTree.focusNode(id);
}

function removeSelectedPermission(id) {
  const role = roleOf(selectedRoleId);
  if (!permissionTree || !role) return;
  if (role.builtIn && role.allPermissions) return;
  const ids = permissionTree.getCheckedIds().filter(permissionId => permissionId !== id);
  permissionTree.setCheckedIds(ids);
  renderSelectedPermissions();
  updatePermissionFooter();
}

function renderPermissionStatusNote(role) {
  document.getElementById('permissionStatusNote').innerHTML = role && role.status === 'disabled'
    ? '<div class="perm-modal-note is-warning">角色已停用：权限可继续配置，保存后在角色启用前不生效。</div>'
    : '';
}

function updatePermissionFooter() {
  const role = roleOf(selectedRoleId);
  const readonly = !!(role && role.builtIn && role.allPermissions);
  const hint = document.getElementById('permissionSaveHint');
  if (readonly) hint.textContent = '内置超级管理员权限只读';
  else if (isPermissionDirty()) hint.textContent = '有未保存修改';
  else if (role && role.status === 'disabled') hint.textContent = '保存后需启用角色才会生效';
  else hint.textContent = '保存后立即生效';
}

function saveRolePermissions() {
  const role = roleOf(selectedRoleId);
  if (!role) {
    Common.showToast('角色不存在或已删除', 'error');
    renderRoleList();
    renderDetail();
    return;
  }
  if (role.builtIn && role.allPermissions) return;
  const ids = permissionTree ? permissionTree.getCheckedIds() : [];
  const result = PermissionStore.setRolePermissions(selectedRoleId, ids);
  if (!result) {
    Common.showToast('权限保存失败，请刷新后重试', 'error');
    return;
  }
  savedPermissionIds = new Set(ids);
  updatePermissionFooter();
  renderSelectedPermissions();
  renderRoleList();
  updateDetailHeader(role);
  Common.showToast(role.status === 'disabled' ? '权限已保存，角色启用后生效' : '功能权限已保存', 'success');
}

// ===== 角色新增 / 编辑 / 启停 / 删除 =====
function openRoleModal(roleId) {
  editingRoleId = roleId || null;
  const role = editingRoleId ? PermissionStore.getRole(editingRoleId) : null;
  const isBuiltIn = !!(role && role.builtIn);
  document.getElementById('roleModalTitle').textContent = role ? '编辑角色' : '新增角色';
  document.getElementById('roleName').value = role ? role.name : '';
  document.getElementById('roleStatus').value = role ? role.status : 'enabled';
  document.getElementById('roleStatus').disabled = isBuiltIn;
  document.getElementById('roleDesc').value = role ? (role.description || '') : '';
  Common.openModal('roleModal');
  setTimeout(() => document.getElementById('roleName').focus(), 0);
}

function submitRole(event) {
  event.preventDefault();
  const name = document.getElementById('roleName').value.trim();
  const status = document.getElementById('roleStatus').value;
  const description = document.getElementById('roleDesc').value.trim();

  if (name.length < 2 || name.length > 30) {
    Common.showToast('角色名称需为2～30个字符', 'error');
    return false;
  }
  if (PermissionStore.isRoleNameTaken(name, editingRoleId)) {
    Common.showToast('角色名称已存在，请更换后再保存', 'error');
    return false;
  }

  if (editingRoleId) {
    PermissionStore.updateRole(editingRoleId, { name, description, status });
    Common.closeModal('roleModal');
    const updated = roleOf(editingRoleId);
    renderRoleList();
    updateDetailHeader(updated);
    if (activeTab === 'users') {
      renderUsersPanel(updated);
    } else {
      renderPermissionStatusNote(updated);
      updatePermissionFooter();
    }
    Common.showToast('角色信息已更新', 'success');
  } else {
    const created = PermissionStore.addRole({ name, description, status });
    Common.closeModal('roleModal');
    activeTab = 'users';
    applySelection(created.id, 'users');
    Common.showToast('角色已新增', 'success');
  }
  return false;
}

function toggleCurrentRoleStatus() {
  const role = roleOf(selectedRoleId);
  if (!role) return;
  if (role.builtIn) {
    Common.showToast('内置超级管理员不可停用', 'warning');
    return;
  }
  const disabling = role.status === 'enabled';
  Common.confirm({
    title: disabling ? '停用角色' : '启用角色',
    content: disabling
      ? '停用「' + esc(role.name) + '」后，该角色权限立即不生效，已有人员与部门关联保留；停用期间不允许新增关联。确认停用？'
      : '启用「' + esc(role.name) + '」后，该角色权限恢复生效。确认启用？',
    okText: disabling ? '确认停用' : '确认启用',
    danger: disabling,
    onOk: function () {
      PermissionStore.setRoleStatus(selectedRoleId, disabling ? 'disabled' : 'enabled');
      const updated = roleOf(selectedRoleId);
      renderRoleList();
      updateDetailHeader(updated);
      if (activeTab === 'users') {
        renderUsersPanel(updated);
      } else {
        renderPermissionStatusNote(updated);
        updatePermissionFooter();
      }
      Common.showToast(disabling ? '角色已停用' : '角色已启用', 'success');
    }
  });
}

function deleteCurrentRole() {
  const role = roleOf(selectedRoleId);
  if (!role) return;
  if (role.builtIn) {
    Common.showToast('内置超级管理员不可删除', 'warning');
    return;
  }
  const userCount = PermissionStore.getRoleUserCount(selectedRoleId);
  if (userCount > 0) {
    Common.confirm({
      title: '无法删除',
      content: '角色「' + esc(role.name) + '」已关联 ' + userCount + ' 个用户（含关联部门在职成员），请先在“用户配置”中移除全部关联后再删除。',
      okText: '我知道了',
      onOk: function () {}
    });
    return;
  }
  const deleteIndex = Math.max(0, filteredRoles.findIndex(item => item.id === selectedRoleId));
  Common.confirm({
    title: '删除确认',
    content: '确定要删除角色「' + esc(role.name) + '」吗？删除后角色及其权限关联不可恢复。',
    okText: '确定删除',
    danger: true,
    onOk: function () {
      PermissionStore.deleteRole(selectedRoleId);
      selectedRoleId = null;
      resetUserDraft();
      resetPermissionDraft();
      renderRoleList();
      const next = filteredRoles[Math.min(deleteIndex, filteredRoles.length - 1)] || null;
      applySelection(next ? next.id : null, activeTab);
      Common.showToast('角色已删除', 'success');
    }
  });
}

// ===== 初始化 =====
document.getElementById('roleList').addEventListener('click', event => {
  const card = event.target.closest('[data-role-id]');
  if (card) selectRole(card.getAttribute('data-role-id'));
});

const selectedPermList = document.getElementById('selectedPermList');
selectedPermList.addEventListener('click', event => {
  const deleteBtn = event.target.closest('[data-perm-remove]');
  if (deleteBtn) {
    event.stopPropagation();
    removeSelectedPermission(deleteBtn.getAttribute('data-perm-remove'));
    return;
  }
  const uncheck = event.target.closest('[data-perm-uncheck]');
  if (uncheck) {
    event.stopPropagation();
    removeSelectedPermission(uncheck.getAttribute('data-perm-uncheck'));
    return;
  }
  const toggle = event.target.closest('[data-perm-toggle]');
  if (toggle) {
    toggleSelectedPermissionGroup(toggle);
    return;
  }
  const item = event.target.closest('[data-perm-id]');
  if (item) locatePermissionNode(item.getAttribute('data-perm-id'));
});
selectedPermList.addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const uncheck = event.target.closest('[data-perm-uncheck]');
  if (uncheck) {
    event.preventDefault();
    removeSelectedPermission(uncheck.getAttribute('data-perm-uncheck'));
    return;
  }
  const toggle = event.target.closest('[data-perm-toggle]');
  if (toggle) {
    event.preventDefault();
    toggleSelectedPermissionGroup(toggle);
    return;
  }
  const item = event.target.closest('[data-perm-id]');
  if (!item) return;
  event.preventDefault();
  locatePermissionNode(item.getAttribute('data-perm-id'));
});

renderRoleList();
applySelection(filteredRoles[0] ? filteredRoles[0].id : null, 'users');