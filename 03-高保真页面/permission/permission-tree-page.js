/* 功能权限 - 权限树维护 */
Common.initLayout({ basePath: '../', sidebarId: 'sidebar', activeMenuId: 'permission-tree', headerId: 'header' });

const PermissionStore = window.PermissionStore;
const esc = value => String(value == null ? '' : value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const TYPE_LABELS = { directory: '目录', menu: '菜单', page: '页面', action: '操作' };
const MAX_DEPTH = 5;

let editingNodeId = null;
let selectedNodeId = '';
let permissionTree = null;
let modalMode = 'node';
let operationParentId = '';
const CODE_PATTERN = /^[A-Za-z][A-Za-z0-9:_.-]{1,99}$/;

function nodeStatusTags(node) {
  let html = node.status === 'enabled'
    ? '<span class="tag tag-green">启用</span>'
    : '<span class="tag tag-default">停用</span>';
  if (node.status === 'enabled' && !PermissionStore.isAncestorEnabled(node.id)) {
    html += '<span class="tag tag-orange">上级停用</span>';
  }
  return html;
}

function operationStatusTag(op) {
  if (op.status === 'disabled') return '<span class="tag tag-default">停用</span>';
  if (!PermissionStore.isAncestorEnabled(op.id)) return '<span class="tag tag-orange">上级停用</span>';
  return '<span class="tag tag-green">启用</span>';
}

function renderOperationTable(containerId, operations) {
  if (!operations.length) {
    return '<div class="permission-op-empty">该功能资源暂无关联操作，点击“新增操作”添加按钮级权限。</div>';
  }
  const rows = operations.map(op => {
    return '<tr data-op-id="' + esc(op.id) + '">' +
      '<td><div class="perm-op-name" title="' + esc(op.name) + '">' + esc(op.name) + '</div></td>' +
      '<td><span class="perm-op-code" title="' + esc(op.code) + '">' + esc(op.code) + '</span></td>' +
      '<td class="col-center">' + operationStatusTag(op) + '</td>' +
      '<td class="col-center perm-op-sort">' +
        '<button type="button" class="perm-op-move" onclick="moveOperation(\'' + op.id + '\',-1)" title="上移">↑</button>' +
        '<button type="button" class="perm-op-move" onclick="moveOperation(\'' + op.id + '\',1)" title="下移">↓</button>' +
      '</td>' +
      '<td class="col-center"><span class="perm-op-actions">' +
        '<button type="button" class="btn-link" onclick="openOperationModal(\'' + containerId + '\',\'' + op.id + '\')">编辑</button>' +
        '<button type="button" class="btn-link" onclick="toggleOperationStatus(\'' + op.id + '\')">' + (op.status === 'enabled' ? '停用' : '启用') + '</button>' +
        '<button type="button" class="btn-link link-danger" onclick="removeOperation(\'' + op.id + '\')">删除</button>' +
      '</span></td>' +
    '</tr>';
  }).join('');
  return '<div class="permission-op-table"><table>' +
    '<thead><tr><th>操作名称</th><th>唯一标识码</th><th class="col-center">状态</th><th class="col-center">排序</th><th class="col-center">操作</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table></div>';
}

function renderDetail(node) {
  const panel = document.getElementById('detailPanel');
  if (!node) {
    selectedNodeId = '';
    panel.innerHTML = '<div class="permission-detail-placeholder"><div class="placeholder-state"><div class="placeholder-icon">权</div><div class="placeholder-text">请选择左侧功能资源</div><div class="placeholder-hint">选择目录、菜单或页面后，可在此维护其关联的操作权限</div></div></div>';
    return;
  }
  selectedNodeId = node.id;
  const parent = node.parentId ? PermissionStore.getNode(node.parentId) : null;
  const roleCount = PermissionStore.getNodeRoleCount(node.id);
  const operations = PermissionStore.getChildren(node.id).filter(item => item.type === 'action');
  const isAction = node.type === 'action';

  const actions = [];
  if (!isAction) {
    actions.push('<button class="btn btn-primary" type="button" onclick="openChildNodeModal(\'' + node.id + '\')">＋ 新增子级</button>');
  }
  actions.push('<button class="btn" type="button" onclick="openEditNodeModal(\'' + node.id + '\')">编辑</button>');
  actions.push('<button class="btn" type="button" onclick="moveNode(\'' + node.id + '\',-1)">上移</button>');
  actions.push('<button class="btn" type="button" onclick="moveNode(\'' + node.id + '\',1)">下移</button>');
  actions.push('<button class="btn" type="button" onclick="toggleNodeStatus(\'' + node.id + '\')">' + (node.status === 'enabled' ? '停用' : '启用') + '</button>');
  actions.push('<button class="btn btn-danger" type="button" onclick="removeNode(\'' + node.id + '\')">删除</button>');

  const meta = [];
  meta.push('<span class="permission-detail-meta-item">唯一标识码：<span class="mono">' + esc(node.code) + '</span></span>');
  meta.push('<span class="permission-detail-meta-item">上级节点：' + (parent ? esc(parent.name) : '顶级节点') + '</span>');
  meta.push('<span class="permission-detail-meta-item">关联角色：' + roleCount + ' 个</span>');

  panel.innerHTML = '' +
    '<div class="permission-detail-head">' +
      '<div class="permission-detail-head-main">' +
        '<div class="permission-detail-title-row">' +
          '<h2 class="permission-detail-title">' + esc(node.name) + '</h2>' +
          '<div class="permission-detail-tags">' + nodeStatusTags(node) +
            (node.source === 'system' ? '<span class="tag tag-blue">系统生成</span>' : '<span class="tag tag-default">自定义</span>') +
          '</div>' +
        '</div>' +
        '<div class="permission-detail-meta">' + meta.join('') + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="permission-detail-actions">' + actions.join('') + '</div>' +
    '<div class="permission-op-section">' +
      '<div class="permission-op-head">' +
        '<span class="permission-op-title">关联操作</span>' +
        '<span class="permission-op-count">共 ' + operations.length + ' 项</span>' +
        '<button class="btn btn-primary" type="button" onclick="openOperationModal(\'' + node.id + '\')">＋ 新增操作</button>' +
      '</div>' +
      renderOperationTable(node.id, operations) +
    '</div>';
}

// ===== 新增 / 编辑节点 =====
function parentOptionLabel(node) {
  const depth = PermissionStore.getNodeDepth(node.id);
  return '　'.repeat(Math.max(0, depth - 1)) + node.name;
}

function fillParentOptions(excludeNodeId, selectedParentId, isNew) {
  const select = document.getElementById('nodeParent');
  const options = ['<option value="">顶级节点</option>'];
  let candidates;
  if (isNew) {
    candidates = PermissionStore.getNodes()
      .filter(node => node.type !== 'action' && PermissionStore.getNodeDepth(node.id) < MAX_DEPTH);
  } else {
    candidates = PermissionStore.getEligibleParents(excludeNodeId);
  }
  candidates
    .sort((a, b) => {
      const depthDiff = PermissionStore.getNodeDepth(a.id) - PermissionStore.getNodeDepth(b.id);
      if (depthDiff !== 0) return depthDiff;
      return String(a.name).localeCompare(String(b.name), 'zh-CN');
    })
    .forEach(node => {
      options.push('<option value="' + esc(node.id) + '">' + esc(parentOptionLabel(node)) + '</option>');
    });
  select.innerHTML = options.join('');
  select.value = selectedParentId || '';
  if (select.value !== (selectedParentId || '')) select.value = '';
}

function nextSort(parentId) {
  const siblings = PermissionStore.getChildren(parentId || '');
  if (!siblings.length) return 0;
  return Math.max.apply(null, siblings.map(node => Number(node.sort) || 0)) + 10;
}

function fillOperationParent(parentId) {
  const select = document.getElementById('nodeParent');
  const parent = PermissionStore.getNode(parentId);
  select.innerHTML = '<option value="' + esc(parentId) + '">' + esc(parent ? parent.name : '上级节点') + '</option>';
  select.value = parentId;
  select.disabled = true;
}

function inferNodeType(parentId) {
  if (!parentId) return 'directory';
  const depth = PermissionStore.getNodeDepth(parentId) + 1;
  if (depth <= 1) return 'directory';
  if (depth === 2) return 'menu';
  return 'page';
}

function openNodeModal(config) {
  modalMode = config.mode === 'operation' ? 'operation' : 'node';
  const isOperation = modalMode === 'operation';
  editingNodeId = config.nodeId || null;
  operationParentId = config.parentId || '';
  const node = editingNodeId ? PermissionStore.getNode(editingNodeId) : null;
  const parentId = node ? (node.parentId || '') : (config.parentId || '');
  const isEdit = !!node;

  document.getElementById('nodeModalTitle').textContent = isOperation
    ? (isEdit ? '编辑操作权限' : '新增操作权限')
    : (isEdit ? '编辑权限节点' : '新增权限节点');

  const parentLabel = document.getElementById('nodeParentLabel');
  if (isOperation) {
    fillOperationParent(parentId);
    parentLabel.innerHTML = '所属资源';
  } else {
    fillParentOptions(editingNodeId, parentId, !isEdit);
    document.getElementById('nodeParent').disabled = false;
    parentLabel.innerHTML = '<span class="required">*</span>上级节点';
  }

  document.getElementById('nodeName').value = node ? node.name : '';
  document.getElementById('nodeCode').value = node ? node.code : '';
  document.getElementById('nodeCode').disabled = isEdit;
  document.getElementById('nodeStatus').value = node ? node.status : 'enabled';
  document.getElementById('nodeRemark').value = node ? (node.remark || '') : '';
  Common.openModal('nodeModal');
  setTimeout(() => document.getElementById('nodeName').focus(), 0);
}

function openOperationModal(parentId, operationId) {
  if (operationId) {
    const op = PermissionStore.getNode(operationId);
    if (!op) return;
    openNodeModal({ mode: 'operation', nodeId: operationId, parentId: parentId });
    return;
  }
  openNodeModal({ mode: 'operation', parentId: parentId });
}

function openRootNodeModal() {
  openNodeModal({ parentId: '', type: 'directory' });
}

function openChildNodeModal(parentId) {
  const parent = PermissionStore.getNode(parentId);
  if (!parent) return;
  if (parent.type === 'action') {
    Common.showToast('操作节点不能包含子节点', 'warning');
    return;
  }
  if (PermissionStore.getNodeDepth(parentId) >= MAX_DEPTH) {
    Common.showToast('权限树最多支持5级，不能继续新增子级', 'warning');
    return;
  }
  openNodeModal({ parentId: parentId });
}

function openEditNodeModal(nodeId) {
  const node = PermissionStore.getNode(nodeId);
  if (!node) return;
  openNodeModal({ nodeId: nodeId });
}

function applyNodeEdit(data) {
  PermissionStore.updateNode(editingNodeId, data);
  const id = editingNodeId;
  Common.closeModal('nodeModal');
  permissionTree.setKeyword('');
  permissionTree.refresh(id);
  renderDetail(PermissionStore.getNode(id));
  Common.showToast('权限节点已更新', 'success');
}

function submitNode(event) {
  event.preventDefault();
  const parentId = document.getElementById('nodeParent').value;
  const name = document.getElementById('nodeName').value.trim();
  const code = document.getElementById('nodeCode').value.trim();
  const status = document.getElementById('nodeStatus').value;
  const remark = document.getElementById('nodeRemark').value.trim();

  if (!name || name.length > 50) {
    Common.showToast('节点名称需为1～50个字符', 'error');
    return false;
  }
  if (modalMode === 'operation') {
    return submitOperation({ parentId, name, code, status, remark });
  }

  if (!editingNodeId) {
    const parentCheck = PermissionStore.validateNewNodeParent(parentId);
    if (!parentCheck.ok) {
      Common.showToast(parentCheck.message, 'error');
      return false;
    }
    if (PermissionStore.isNodeNameTaken(parentId, name)) {
      Common.showToast('同一上级下已存在同名节点', 'error');
      return false;
    }
    if (!CODE_PATTERN.test(code)) {
      Common.showToast('唯一标识码需为2～100位，以字母开头，仅允许字母、数字、冒号、下划线、点、短横线', 'error');
      return false;
    }
    if (PermissionStore.isNodeCodeTaken(code)) {
      Common.showToast('唯一标识码已存在，请更换后再保存', 'error');
      return false;
    }
    const type = inferNodeType(parentId);
    const result = PermissionStore.addNode({
      parentId,
      type,
      name,
      code,
      route: '',
      sort: nextSort(parentId),
      status,
      remark
    });
    Common.closeModal('nodeModal');
    permissionTree.setKeyword('');
    permissionTree.refresh(result.node.id);
    renderDetail(PermissionStore.getNode(result.node.id));
    Common.showToast(result.viewNode ? '节点已新增，并自动生成“查看”操作' : '节点已新增', 'success');
    return false;
  }

  const node = PermissionStore.getNode(editingNodeId);
  if (!node) {
    Common.showToast('节点不存在或已被删除', 'error');
    Common.closeModal('nodeModal');
    return false;
  }
  const parentCheck = PermissionStore.validateNodeParent(editingNodeId, parentId);
  if (!parentCheck.ok) {
    Common.showToast(parentCheck.message, 'error');
    return false;
  }
  if (PermissionStore.isNodeNameTaken(parentId, name, editingNodeId)) {
    Common.showToast('同一上级下已存在同名节点', 'error');
    return false;
  }

  const data = { parentId, name, status, remark };
  const descendantCount = PermissionStore.getDescendantIds(editingNodeId).length;
  if (status === 'disabled' && node.status === 'enabled' && descendantCount > 0) {
    Common.confirm({
      title: '停用节点',
      content: '停用「' + esc(name) + '」将级联停用其下 ' + descendantCount + ' 个子孙节点，相关授权保留但不生效。确认继续？',
      okText: '确认停用',
      danger: true,
      onOk: function () { applyNodeEdit(data); }
    });
    return false;
  }
  applyNodeEdit(data);
  return false;
}

// ===== 操作权限维护 =====
function submitOperation(data) {
  if (!editingNodeId) {
    const parentCheck = PermissionStore.validateNewNodeParent(operationParentId);
    if (!parentCheck.ok) {
      Common.showToast(parentCheck.message, 'error');
      return false;
    }
    if (PermissionStore.isNodeNameTaken(operationParentId, data.name)) {
      Common.showToast('该功能资源下已存在同名操作', 'error');
      return false;
    }
    if (!CODE_PATTERN.test(data.code)) {
      Common.showToast('唯一标识码需为2～100位，以字母开头，仅允许字母、数字、冒号、下划线、点、短横线', 'error');
      return false;
    }
    if (PermissionStore.isNodeCodeTaken(data.code)) {
      Common.showToast('唯一标识码已存在，请更换后再保存', 'error');
      return false;
    }
    PermissionStore.addNode({
      parentId: operationParentId,
      type: 'action',
      name: data.name,
      code: data.code,
      route: '',
      sort: nextSort(operationParentId),
      status: data.status,
      remark: data.remark
    });
    Common.closeModal('nodeModal');
    permissionTree.refresh(operationParentId);
    renderDetail(PermissionStore.getNode(operationParentId));
    Common.showToast('操作权限已新增', 'success');
    return false;
  }

  const op = PermissionStore.getNode(editingNodeId);
  if (!op) {
    Common.showToast('操作权限不存在或已被删除', 'error');
    Common.closeModal('nodeModal');
    return false;
  }
  if (PermissionStore.isNodeNameTaken(op.parentId, data.name, editingNodeId)) {
    Common.showToast('该功能资源下已存在同名操作', 'error');
    return false;
  }
  PermissionStore.updateNode(editingNodeId, { name: data.name, status: data.status, remark: data.remark });
  Common.closeModal('nodeModal');
  permissionTree.refresh(op.parentId);
  renderDetail(PermissionStore.getNode(op.parentId));
  Common.showToast('操作权限已更新', 'success');
  return false;
}

function toggleOperationStatus(operationId) {
  const op = PermissionStore.getNode(operationId);
  if (!op) return;
  const disabling = op.status === 'enabled';
  Common.confirm({
    title: disabling ? '停用操作' : '启用操作',
    content: disabling
      ? '停用「' + esc(op.name) + '」后不可新增授权，已授权关系保留但不生效。确认停用？'
      : '启用「' + esc(op.name) + '」后恢复可授权状态，若上级节点停用仍需先启用上级。确认启用？',
    okText: disabling ? '确认停用' : '确认启用',
    danger: disabling,
    onOk: function () {
      PermissionStore.setNodeStatus(operationId, disabling ? 'disabled' : 'enabled');
      permissionTree.refresh(selectedNodeId);
      renderDetail(PermissionStore.getNode(selectedNodeId));
      Common.showToast(disabling ? '操作权限已停用' : '操作权限已启用', 'success');
    }
  });
}

function moveOperation(operationId, direction) {
  const op = PermissionStore.getNode(operationId);
  if (!op) return;
  const moved = PermissionStore.moveNodeSort(operationId, direction);
  if (!moved) {
    Common.showToast(direction < 0 ? '当前操作已在首位' : '当前操作已在末位', 'info');
    return;
  }
  renderDetail(PermissionStore.getNode(op.parentId));
}

function removeOperation(operationId) {
  const op = PermissionStore.getNode(operationId);
  if (!op) return;
  const check = PermissionStore.canDeleteNode(operationId);
  if (!check.ok) {
    Common.confirm({
      title: '无法删除',
      content: check.message + '。',
      okText: '我知道了',
      onOk: function () {}
    });
    return;
  }
  Common.confirm({
    title: '删除确认',
    content: '确定要删除操作「' + esc(op.name) + '」吗？删除后不可恢复。',
    okText: '确定删除',
    danger: true,
    onOk: function () {
      PermissionStore.deleteNode(operationId);
      permissionTree.refresh(selectedNodeId);
      renderDetail(PermissionStore.getNode(selectedNodeId));
      Common.showToast('操作权限已删除', 'success');
    }
  });
}

// ===== 启停、排序、删除 =====
function toggleNodeStatus(nodeId) {
  const node = PermissionStore.getNode(nodeId);
  if (!node) return;
  const disabling = node.status === 'enabled';
  const descendantCount = PermissionStore.getDescendantIds(nodeId).length;
  const content = disabling
    ? '停用「' + esc(node.name) + '」后，该节点及其全部子孙节点不可新增授权，已授权关系保留但不生效。' +
      (descendantCount > 0 ? '将级联停用 ' + descendantCount + ' 个子孙节点。' : '') + '确认停用？'
    : '启用「' + esc(node.name) + '」仅启用当前节点，不自动启用其子孙节点。确认启用？';
  Common.confirm({
    title: disabling ? '停用节点' : '启用节点',
    content: content,
    okText: disabling ? '确认停用' : '确认启用',
    danger: disabling,
    onOk: function () {
      PermissionStore.setNodeStatus(nodeId, disabling ? 'disabled' : 'enabled');
      permissionTree.refresh(nodeId);
      renderDetail(PermissionStore.getNode(nodeId));
      Common.showToast(disabling ? '节点已停用' : '节点已启用', 'success');
    }
  });
}

function moveNode(nodeId, direction) {
  const moved = PermissionStore.moveNodeSort(nodeId, direction);
  if (!moved) {
    Common.showToast(direction < 0 ? '当前节点已在同级首位' : '当前节点已在同级末位', 'info');
    return;
  }
  permissionTree.refresh(nodeId);
  renderDetail(PermissionStore.getNode(nodeId));
}

function removeNode(nodeId) {
  const node = PermissionStore.getNode(nodeId);
  if (!node) return;
  const check = PermissionStore.canDeleteNode(nodeId);
  if (!check.ok) {
    Common.confirm({
      title: '无法删除',
      content: check.message + '。',
      okText: '我知道了',
      onOk: function () {}
    });
    return;
  }
  const extra = node.source === 'system'
    ? '该节点由系统菜单生成，删除后可能影响后端鉴权，请谨慎操作。'
    : '删除后不可恢复。';
  Common.confirm({
    title: '删除确认',
    content: '确定要删除' + (TYPE_LABELS[node.type] || '') + '节点「' + esc(node.name) + '」吗？' + extra,
    okText: '确定删除',
    danger: true,
    onOk: function () {
      const parentId = node.parentId || '';
      PermissionStore.deleteNode(nodeId);
      permissionTree.setKeyword('');
      permissionTree.refresh(parentId);
      renderDetail(parentId ? PermissionStore.getNode(parentId) : null);
      Common.showToast('权限节点已删除', 'success');
    }
  });
}

// ===== 同步菜单 =====
function syncMenuNodes() {
  const result = PermissionStore.syncFromMenu();
  permissionTree.setKeyword('');
  permissionTree.refresh(selectedNodeId);
  renderDetail(selectedNodeId ? PermissionStore.getNode(selectedNodeId) : null);
  Common.showToast(result.added > 0 ? '已从菜单同步新增 ' + result.added + ' 个节点' : '菜单节点已是最新', result.added > 0 ? 'success' : 'info');
}

// ===== 初始化 =====
function initPage() {
  const roots = PermissionStore.getChildren('');
  // 默认选中首个带操作的功能资源，便于直接维护按钮级权限。
  const firstWithOperations = PermissionStore.getNodes().find(node =>
    node.type === 'page' && PermissionStore.getChildren(node.id).some(child => child.type === 'action'));
  const initialId = firstWithOperations ? firstWithOperations.id : (roots.length ? roots[0].id : '');
  permissionTree = new window.PermissionTree({
    container: document.getElementById('treeHost'),
    mode: 'manage',
    store: PermissionStore,
    showType: false,
    hiddenTypes: ['action'],
    selectedId: initialId,
    onSelect: function (node) { renderDetail(node); },
    onAction: function (action, node) {
      if (action === 'add') openChildNodeModal(node.id);
      else if (action === 'edit') openEditNodeModal(node.id);
      else if (action === 'delete') removeNode(node.id);
    }
  });
  renderDetail(initialId ? PermissionStore.getNode(initialId) : null);
}

initPage();