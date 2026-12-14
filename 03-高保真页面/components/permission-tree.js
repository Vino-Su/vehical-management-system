/**
 * 功能权限树 - 公共组件
 *
 * 用法：
 *   const tree = new PermissionTree({
 *     container: document.getElementById('tree'),
 *     mode: 'manage' | 'assign',
 *     store: window.PermissionStore,
 *     selectedId: '',              // 管理模式选中节点
 *     checkedIds: [],              // 授权模式已选操作节点
 *     readonly: false,             // 只读（超级管理员）
 *     showCode: false,             // 是否在节点行展示唯一标识码，默认不展示
 *     showSelectedSummary: true,   // 授权模式底部是否展示“已选 X 项”，默认展示
 *     hiddenTypes: ['action'],     // 管理模式隐藏指定类型节点（操作节点在右侧面板维护）
 *     onSelect: function (node) {},
 *     onChange: function (ids) {}
 *   });
 *
 * 管理模式：单节点选中，展示名称与启停状态（唯一标识码可选展示），行内提供新增子级、编辑、删除快捷入口。
 * 授权模式：仅操作叶子可勾选，父级三态联动，停用节点及其下级不可授权。
 */
(function () {
  'use strict';

  const TYPE_LABELS = {
    directory: '目录',
    menu: '菜单',
    page: '页面',
    action: '操作'
  };
  const TYPE_CLASS = {
    directory: 'dir',
    menu: 'menu',
    page: 'page',
    action: 'action'
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function highlight(text, keyword) {
    const raw = String(text == null ? '' : text);
    if (!keyword) return escapeHtml(raw);
    const lower = raw.toLowerCase();
    const key = keyword.toLowerCase();
    const index = lower.indexOf(key);
    if (index === -1) return escapeHtml(raw);
    return escapeHtml(raw.slice(0, index)) +
      '<mark>' + escapeHtml(raw.slice(index, index + key.length)) + '</mark>' +
      escapeHtml(raw.slice(index + key.length));
  }

  function compareNodes(a, b) {
    const sortDiff = Number(a.sort || 0) - Number(b.sort || 0);
    if (sortDiff !== 0) return sortDiff;
    return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN');
  }

  class PermissionTree {
    constructor(options) {
      this.opts = options || {};
      this.container = this.opts.container;
      this.store = this.opts.store || window.PermissionStore;
      this.mode = this.opts.mode === 'assign' ? 'assign' : 'manage';
      this.readonly = !!this.opts.readonly;
      this.showType = this.opts.showType === true;
      this.showCode = this.opts.showCode === true;
      this.showSelectedSummary = this.opts.showSelectedSummary !== false;
      this.hiddenTypes = new Set(this.opts.hiddenTypes || []);
      this.readonlyTip = this.opts.readonlyTip || '';
      this.selectedId = this.opts.selectedId || '';
      this.checkedIds = new Set(this.opts.checkedIds || []);
      this.expanded = new Set();
      this.keyword = '';
      this.onSelect = typeof this.opts.onSelect === 'function' ? this.opts.onSelect : function () {};
      this.onChange = typeof this.opts.onChange === 'function' ? this.opts.onChange : function () {};
      this.onAction = typeof this.opts.onAction === 'function' ? this.opts.onAction : function () {};
      this.buildModel();
      this.expandInitial();
      this.render();
    }

    buildModel() {
      const all = this.store.getNodes().filter(node => !this.hiddenTypes.has(node.type));
      this.allNodes = all;
      this.nodeMap = new Map();
      this.childrenMap = new Map();
      all.forEach(node => {
        this.nodeMap.set(node.id, node);
        const pid = node.parentId || '';
        if (!this.childrenMap.has(pid)) this.childrenMap.set(pid, []);
        this.childrenMap.get(pid).push(node);
      });
      this.childrenMap.forEach(list => list.sort(compareNodes));
      this.effectiveMap = new Map();
      const walk = (node, ancestorsEnabled) => {
        const effective = ancestorsEnabled && node.status === 'enabled';
        this.effectiveMap.set(node.id, effective);
        (this.childrenMap.get(node.id) || []).forEach(child => walk(child, effective));
      };
      (this.childrenMap.get('') || []).forEach(root => walk(root, true));
    }

    expandInitial() {
      this.expanded = new Set();
      (this.childrenMap.get('') || []).forEach(node => {
        if ((this.childrenMap.get(node.id) || []).length) this.expanded.add(node.id);
      });
      if (this.selectedId) this.expandAncestors(this.selectedId);
    }

    expandAncestors(id) {
      let node = this.nodeMap.get(id);
      while (node && node.parentId) {
        this.expanded.add(node.parentId);
        node = this.nodeMap.get(node.parentId);
      }
    }

    isGrantable(node) {
      return !!node && node.type === 'action' && this.effectiveMap.get(node.id) === true;
    }

    collectGrantableLeaves(id) {
      const result = [];
      const node = this.nodeMap.get(id);
      if (!node) return result;
      if (node.type === 'action') {
        if (this.isGrantable(node)) result.push(node.id);
        return result;
      }
      const stack = (this.childrenMap.get(id) || []).slice();
      while (stack.length) {
        const current = stack.pop();
        if (current.type === 'action') {
          if (this.isGrantable(current)) result.push(current.id);
        } else {
          (this.childrenMap.get(current.id) || []).forEach(child => stack.push(child));
        }
      }
      return result;
    }

    isChecked(id) {
      return this.checkedIds.has(id);
    }

    collectLeaves(id) {
      const result = [];
      const node = this.nodeMap.get(id);
      if (!node) return result;
      if (node.type === 'action') return [node.id];
      const stack = (this.childrenMap.get(id) || []).slice();
      while (stack.length) {
        const current = stack.pop();
        if (current.type === 'action') result.push(current.id);
        else (this.childrenMap.get(current.id) || []).forEach(child => stack.push(child));
      }
      return result;
    }

    leafState(id) {
      const leaves = this.collectLeaves(id);
      if (!leaves.length) return 'none';
      const checkedCount = leaves.filter(leafId => this.checkedIds.has(leafId)).length;
      if (checkedCount === 0) return 'unchecked';
      if (checkedCount === leaves.length) return 'checked';
      return 'indeterminate';
    }

    computeVisibleSet() {
      if (!this.keyword) return null;
      const key = this.keyword.toLowerCase();
      const visible = new Set();
      this.allNodes.forEach(node => {
        const matched = String(node.name || '').toLowerCase().indexOf(key) > -1 ||
          String(node.code || '').toLowerCase().indexOf(key) > -1;
        if (!matched) return;
        visible.add(node.id);
        let parent = this.nodeMap.get(node.parentId);
        while (parent) {
          visible.add(parent.id);
          parent = this.nodeMap.get(parent.parentId);
        }
      });
      return visible;
    }

    renderNode(node, depth, visibleSet) {
      if (visibleSet && !visibleSet.has(node.id)) return '';
      const children = this.childrenMap.get(node.id) || [];
      const hasChildren = children.length > 0;
      const isExpanded = this.expanded.has(node.id) || (this.keyword && hasChildren);
      const isSelected = this.mode === 'manage' && node.id === this.selectedId;
      const effective = this.effectiveMap.get(node.id) === true;
      const classes = ['ptree-node'];
      if (isExpanded) classes.push('is-expanded');
      if (isSelected) classes.push('is-selected');
      if (!effective) classes.push('is-disabled');

      const statusTag = this.renderStatus(node, effective);
      const checkHtml = this.mode === 'assign' ? this.renderCheck(node) : '';
      const actionsHtml = this.mode === 'manage' && !this.readonly ? this.renderRowActions(node) : '';

      const childHtml = hasChildren
        ? '<div class="ptree-children">' + children.map(child => this.renderNode(child, depth + 1, visibleSet)).join('') + '</div>'
        : '';

      return '' +
        '<div class="' + classes.join(' ') + '" data-id="' + escapeHtml(node.id) + '" data-depth="' + depth + '">' +
          '<div class="ptree-row" data-id="' + escapeHtml(node.id) + '" style="padding-left:' + (8 + depth * 18) + 'px">' +
            '<span class="ptree-caret' + (hasChildren ? '' : ' is-leaf') + '" data-caret="1">▶</span>' +
            checkHtml +
            (this.showType ? '<span class="ptree-type ptree-type-' + (TYPE_CLASS[node.type] || 'action') + '">' + TYPE_LABELS[node.type] + '</span>' : '') +
            '<span class="ptree-name" title="' + escapeHtml(node.name) + '">' + highlight(node.name, this.keyword) + '</span>' +
            (this.showCode ? '<span class="ptree-code" title="唯一标识码：' + escapeHtml(node.code) + '">' + escapeHtml(node.code) + '</span>' : '') +
            '<span class="ptree-spacer"></span>' +
            statusTag +
            actionsHtml +
          '</div>' +
          childHtml +
        '</div>';
    }

    renderStatus(node, effective) {
      if (this.mode === 'manage') {
        if (node.status === 'disabled') {
          return '<span class="ptree-status ptree-status-disabled">停用</span>';
        }
        return '';
      }
      if (node.status === 'disabled') {
        return '<span class="ptree-status ptree-status-disabled">' + (this.checkedIds.has(node.id) ? '已停用' : '停用') + '</span>';
      }
      if (!effective) {
        return '<span class="ptree-status ptree-status-inherited">' + (this.checkedIds.has(node.id) ? '已停用（上级）' : '上级停用') + '</span>';
      }
      return '';
    }

    renderCheck(node) {
      if (node.type !== 'action') {
        const state = this.leafState(node.id);
        const cls = state === 'checked' ? 'is-checked' : (state === 'indeterminate' ? 'is-indeterminate' : '');
        const disabled = state === 'none' || this.readonly;
        return '<span class="ptree-check ' + cls + (disabled ? ' is-disabled' : '') + '" data-check="1"></span>';
      }
      const grantable = this.isGrantable(node);
      const checked = grantable && this.checkedIds.has(node.id);
      const cls = checked ? 'is-checked' : '';
      return '<span class="ptree-check ' + cls + ((grantable && !this.readonly) ? '' : ' is-disabled') + '" data-check="1"></span>';
    }

    renderRowActions(node) {
      const addBtn = node.type === 'action'
        ? ''
        : '<button type="button" class="ptree-mini-btn" data-action="add" title="新增子级">＋</button>';
      return '<span class="ptree-row-actions">' +
        addBtn +
        '<button type="button" class="ptree-mini-btn" data-action="edit" title="编辑">✎</button>' +
        '<button type="button" class="ptree-mini-btn" data-action="delete" title="删除">✕</button>' +
      '</span>';
    }

    render() {
      if (!this.container) return;
      const visibleSet = this.computeVisibleSet();
      const roots = this.childrenMap.get('') || [];
      const bodyHtml = roots.length
        ? roots.map(node => this.renderNode(node, 0, visibleSet)).join('')
        : '';
      const emptyHtml = (!bodyHtml || (visibleSet && visibleSet.size === 0))
        ? '<div class="ptree-empty">' + (this.keyword ? '未找到匹配的权限节点' : '暂无权限节点') + '</div>'
        : '';

      const expandBtn = this.mode === 'assign'
        ? '<button type="button" class="ptree-tool-btn" data-tool="toggle-expand">展开全部</button>'
        : '';

      this.container.innerHTML = '' +
        '<div class="ptree">' +
          '<div class="ptree-toolbar">' +
            '<div class="ptree-search' + (this.keyword ? ' has-value' : '') + '">' +
              '<svg class="ptree-search-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">' +
                '<circle cx="7" cy="7" r="4.5"></circle><path d="M10.5 10.5L14 14"></path>' +
              '</svg>' +
              '<input type="text" placeholder="搜索名称或编码" value="' + escapeHtml(this.keyword) + '" data-role="search">' +
              '<button type="button" class="ptree-search-clear" data-role="clear-search" title="清除">×</button>' +
            '</div>' +
            expandBtn +
          '</div>' +
          '<div class="ptree-body">' + bodyHtml + emptyHtml + '</div>' +
          this.renderSummary() +
          (this.readonly && this.readonlyTip ? '<div class="ptree-readonly-tip">' + escapeHtml(this.readonlyTip) + '</div>' : '') +
        '</div>';

      this.bindToolbarEvents();
      this.bindBodyEvents();
    }

    renderSummary() {
      if (this.mode === 'assign') {
        const total = this.checkedIds.size;
        const countHtml = this.showSelectedSummary
          ? '<span>已选 <strong>' + total + '</strong> 项</span>'
          : '';
        return '<div class="ptree-summary"><span>仅操作节点可授权，父级勾选表示其下全部操作</span>' + countHtml + '</div>';
      }
      const total = this.allNodes.length;
      const actionTotal = this.hiddenTypes.has('action')
        ? this.store.getOperationLeaves().length
        : this.allNodes.filter(node => node.type === 'action').length;
      return '<div class="ptree-summary"><span>共 ' + total + ' 个功能节点</span><span>操作节点 <strong>' + actionTotal + '</strong> 项</span></div>';
    }

    bindToolbarEvents() {
      const search = this.container.querySelector('[data-role="search"]');
      if (search) {
        search.addEventListener('input', () => {
          this.keyword = search.value.trim();
          const wrap = search.parentElement;
          if (wrap) wrap.classList.toggle('has-value', !!this.keyword);
          this.rerenderBody();
          const next = this.container.querySelector('[data-role="search"]');
          if (next) {
            next.focus();
            next.setSelectionRange(next.value.length, next.value.length);
          }
        });
      }

      const clearBtn = this.container.querySelector('[data-role="clear-search"]');
      if (clearBtn) {
        clearBtn.addEventListener('click', event => {
          event.stopPropagation();
          this.keyword = '';
          this.render();
        });
      }

      const expandBtn = this.container.querySelector('[data-tool="toggle-expand"]');
      if (expandBtn) {
        expandBtn.addEventListener('click', () => {
          const allExpanded = this.allNodes.filter(node => (this.childrenMap.get(node.id) || []).length)
            .every(node => this.expanded.has(node.id));
          if (allExpanded) {
            this.expanded = new Set();
            expandBtn.textContent = '展开全部';
          } else {
            this.allNodes.forEach(node => {
              if ((this.childrenMap.get(node.id) || []).length) this.expanded.add(node.id);
            });
            expandBtn.textContent = '收起全部';
          }
          this.rerenderBody();
        });
      }
    }

    bindBodyEvents() {
      this.container.querySelectorAll('.ptree-row').forEach(row => {
        row.addEventListener('click', event => this.handleRowClick(event, row.dataset.id));
      });

      this.container.querySelectorAll('[data-action]').forEach(btn => {
        btn.addEventListener('click', event => {
          event.stopPropagation();
          const row = btn.closest('.ptree-row');
          const node = this.nodeMap.get(row.dataset.id);
          if (!node) return;
          this.onAction(btn.dataset.action, node);
        });
      });
    }

    handleRowClick(event, id) {
      const node = this.nodeMap.get(id);
      if (!node) return;
      const caret = event.target.closest('[data-caret]');
      const check = event.target.closest('[data-check]');

      if (caret) {
        if ((this.childrenMap.get(id) || []).length) {
          if (this.expanded.has(id)) this.expanded.delete(id);
          else this.expanded.add(id);
          this.rerenderBody();
        }
        return;
      }

      if (check) {
        if (this.readonly) return;
        const leaves = this.collectGrantableLeaves(id);
        if (!leaves.length) return;
        const allChecked = leaves.every(leafId => this.checkedIds.has(leafId));
        leaves.forEach(leafId => {
          if (allChecked) this.checkedIds.delete(leafId);
          else this.checkedIds.add(leafId);
        });
        this.rerenderBody();
        this.onChange(Array.from(this.checkedIds));
        return;
      }

      if (this.mode === 'assign') {
        if ((this.childrenMap.get(id) || []).length) {
          if (this.expanded.has(id)) this.expanded.delete(id);
          else this.expanded.add(id);
          this.rerenderBody();
        }
        return;
      }

      this.setSelected(id);
    }

    rerenderBody() {
      const visibleSet = this.computeVisibleSet();
      const body = this.container.querySelector('.ptree-body');
      if (!body) {
        this.render();
        return;
      }
      const roots = this.childrenMap.get('') || [];
      const html = roots.map(node => this.renderNode(node, 0, visibleSet)).join('');
      body.innerHTML = html + ((!html || (visibleSet && visibleSet.size === 0))
        ? '<div class="ptree-empty">' + (this.keyword ? '未找到匹配的权限节点' : '暂无权限节点') + '</div>'
        : '');
      const summary = this.container.querySelector('.ptree-summary');
      if (summary) summary.outerHTML = this.renderSummary();
      this.bindBodyEvents();
    }

    setSelected(id, silent) {
      this.selectedId = id || '';
      if (this.selectedId) {
        this.expandAncestors(this.selectedId);
        this.expanded.add(this.selectedId);
      }
      this.rerenderBody();
      const node = this.nodeMap.get(this.selectedId);
      if (!silent && node) this.onSelect(node);
    }

    setKeyword(keyword) {
      this.keyword = String(keyword || '').trim();
      this.render();
    }

    /**
     * 定位节点：清空搜索、展开祖先并在树内部滚动到可见位置，不改变勾选状态。
     * @param {string} id 节点 ID
     * @returns {boolean} 是否定位成功
     */
    focusNode(id) {
      if (!this.nodeMap.has(id)) return false;
      this.keyword = '';
      this.expandAncestors(id);
      this.expanded.add(id);
      this.render();
      const body = this.container.querySelector('.ptree-body');
      const row = Array.from(this.container.querySelectorAll('.ptree-row')).find(item => item.dataset.id === id);
      if (!body || !row) return false;
      const nodeEl = row.closest('.ptree-node');
      if (nodeEl) nodeEl.classList.add('is-located');
      const bodyRect = body.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      const offset = (rowRect.top - bodyRect.top) - (body.clientHeight - rowRect.height) / 2;
      body.scrollTop = Math.max(0, body.scrollTop + offset);
      setTimeout(() => {
        if (nodeEl) nodeEl.classList.remove('is-located');
      }, 1600);
      return true;
    }

    setCheckedIds(ids) {
      this.checkedIds = new Set(Array.isArray(ids) ? ids : []);
      this.rerenderBody();
    }

    getCheckedIds() {
      return Array.from(this.checkedIds);
    }

    setReadonly(readonly) {
      this.readonly = !!readonly;
      this.render();
    }

    refresh(selectedId) {
      if (selectedId !== undefined) this.selectedId = selectedId || '';
      this.buildModel();
      if (this.selectedId) {
        this.expandAncestors(this.selectedId);
        this.expanded.add(this.selectedId);
      }
      this.render();
      return this.selectedId ? this.nodeMap.get(this.selectedId) : null;
    }
  }

  window.PermissionTree = PermissionTree;
})();