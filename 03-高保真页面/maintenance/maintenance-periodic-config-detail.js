/* 周期运维配置详情：检查标准详情“关联任务配置”与项目周期运维配置“配置明细”共用同一只读详情弹窗内容。 */
(function (global) {
  'use strict';

  const MODAL_ID = 'periodicConfigDetailModal';

  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const STATE_META = {
    enabled: { label: '启用', cls: 'tag-green' },
    disabled: { label: '停用', cls: 'tag-default' },
    invalid: { label: '失效', cls: 'tag-red' },
    unconfigured: { label: '未配置', cls: 'tag-default' }
  };
  const SYNC_META = {
    normal: { label: '已同步', cls: 'tag-green' },
    delayed: { label: '同步延迟', cls: 'tag-orange' },
    failed: { label: '拉取失败', cls: 'tag-red' },
    none: { label: '无数据', cls: 'tag-default' }
  };

  const stateTag = (state) => {
    const meta = STATE_META[state] || STATE_META.disabled;
    return '<span class="tag ' + meta.cls + '">' + meta.label + '</span>';
  };
  const syncTag = (status) => {
    const meta = SYNC_META[status] || SYNC_META.none;
    return '<span class="tag ' + meta.cls + '">' + meta.label + '</span>';
  };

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
      '<div class="pc-exempt-options">' + (options || []).map((item) =>
        '<span class="pc-exempt-chip' + (chosen.includes(item) ? ' is-on' : '') + '">' + esc(item) + '</span>'
      ).join('') + '</div>' +
    '</div>';
  }

  function ruleTableHtml(config, D) {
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

  function sourceSection(config, D) {
    const items = [
      infoItem('来源系统', esc(config.sourceSystem || (D.sync && D.sync.source) || '站内系统')),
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

  function renderMissing(row) {
    const project = row.project || '';
    const plan = row.plan || {};
    const planName = plan.name || '';
    const models = Array.isArray(plan.models) ? plan.models : [];
    return {
      title: esc(planName || '配置详情') + stateTag('unconfigured'),
      sub: esc(project),
      body: '<div class="pc-detail-note">该项目尚未在站内系统创建「' + esc(planName || '—') + '」的周期运维配置，平台暂无可同步数据。</div>' +
        '<section class="pc-detail-section"><h4>基本信息</h4><div class="pc-info-grid">' +
          infoItem('项目', esc(project)) +
          infoItem('检查标准', esc(planName || '—')) +
          infoItem('配置状态', stateTag('unconfigured')) +
          infoItem('适用车型', esc(models.join('、') || '—')) +
        '</div></section>'
    };
  }

  function renderUnavailable(row) {
    const project = (row && row.project) || '';
    const planName = (row && row.plan && row.plan.name) || '';
    return {
      title: '配置详情',
      sub: [project, planName].filter(Boolean).map(esc).join(' · '),
      body: '<div class="pc-warning is-top" role="status"><span class="pc-warning-icon" aria-hidden="true">!</span>' +
        '<span>站内系统配置数据暂不可用，无法查看该配置详情，请稍后重试。</span></div>' +
        '<section class="pc-detail-section"><h4>基本信息</h4><div class="pc-info-grid">' +
          infoItem('项目', esc(project)) +
          infoItem('检查标准', esc(planName || '—')) +
          infoItem('配置状态', '—') +
        '</div></section>'
    };
  }

  function render(row) {
    const D = global.PeriodicConfigData;
    if (!row) return { title: '配置详情', sub: '', body: '' };
    if (!D || !D.configState) return renderUnavailable(row);

    const project = row.project || '';
    const plan = row.plan || (row.config && D.planById ? D.planById(row.config.planId) : null) || null;
    const config = row.config || null;
    if (!config) return renderMissing({ project, plan });

    const state = D.configState(config);
    const invalidInfo = D.configInvalidInfo ? D.configInvalidInfo(config) : null;
    const planMeta = D.planStatusMeta ? D.planStatusMeta(plan, config) : { label: '—' };
    const pending = D.isPendingEffective ? D.isPendingEffective(config) : false;
    const planName = config.planName || (plan && plan.name) || '';

    const title = esc(config.configName || (planName ? planName + '任务配置' : '配置详情')) + stateTag(state);
    const sub = [project, (plan && plan.name) || planName].filter(Boolean).map(esc).join(' · ');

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
      infoItem('项目', esc(config.project || project)) +
      infoItem('检查标准', esc(planName) + '（' + esc(planMeta.label) + '）') +
      infoItem('适用车型', esc((config.models || (plan && plan.models) || []).join('、') || '—')) +
      infoItem('配置状态', stateTag(state));

    if (state === 'invalid' && invalidInfo) {
      basicItems += infoItem('失效类型', esc(invalidInfo.type)) +
        infoItem('失效时间', esc(invalidInfo.at || '—'));
    } else {
      basicItems += infoItem('生效时间', effectiveValue);
    }

    basicItems +=
      infoItem('日例保生成规则', esc(D.noWorkText ? D.noWorkText(config) : '—'), state !== 'invalid') +
      infoItem('创建人', esc(config.createdBy || '—')) +
      infoItem('创建时间', esc(config.createdAt || '—')) +
      infoItem('更新人', esc(config.updatedBy || '—')) +
      infoItem('更新时间', esc(config.updatedAt || '—')) +
      infoItem('备注', esc(config.notes) || '—', true);

    body += '<section class="pc-detail-section"><h4>基本信息</h4><div class="pc-info-grid">' + basicItems + '</div></section>';
    body += '<section class="pc-detail-section"><h4>任务生成规则</h4>' + ruleTableHtml(config, D) + '</section>';
    body += '<section class="pc-detail-section"><h4>豁免车辆状态</h4>' +
      '<div class="pc-exempt-groups">' +
        exemptGroup('车辆资产状态', D.assetExempt, config.asset) +
        exemptGroup('车辆保障状态', D.serviceExempt, config.service) +
      '</div></section>';
    body += '<section class="pc-detail-section"><h4>数据来源与同步</h4>' + sourceSection(config, D) + '</section>';

    return { title, sub, body };
  }

  function ensureModal() {
    let overlay = document.getElementById(MODAL_ID);
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'modal-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'periodicDetailTitle');
    overlay.innerHTML =
      '<div class="modal-box modal-box--lg pc-detail-modal">' +
        '<header class="modal-header pc-modal-header">' +
          '<div class="pc-modal-heading">' +
            '<h3 class="pc-modal-title" id="periodicDetailTitle"></h3>' +
            '<p class="pc-modal-sub" id="periodicDetailSub"></p>' +
          '</div>' +
          '<button class="modal-close pc-modal-close" type="button" id="periodicDetailClose" aria-label="关闭配置详情">×</button>' +
        '</header>' +
        '<div class="modal-body pc-modal-body" id="periodicDetailBody"></div>' +
        '<footer class="modal-footer modal-footer--right">' +
          '<button class="btn" type="button" id="periodicDetailCloseFooter">关闭</button>' +
        '</footer>' +
      '</div>';
    document.body.append(overlay);
    overlay.querySelector('#periodicDetailClose').onclick = () => Common.closeModal(MODAL_ID);
    overlay.querySelector('#periodicDetailCloseFooter').onclick = () => Common.closeModal(MODAL_ID);
    return overlay;
  }

  function open(row) {
    const overlay = ensureModal();
    const view = render(row);
    overlay.querySelector('#periodicDetailTitle').innerHTML = view.title;
    overlay.querySelector('#periodicDetailSub').innerHTML = view.sub;
    overlay.querySelector('#periodicDetailBody').innerHTML = view.body;
    const body = overlay.querySelector('.modal-body');
    if (body) body.scrollTop = 0;
    Common.openModal(MODAL_ID);
    const closeButton = overlay.querySelector('#periodicDetailClose');
    if (closeButton) closeButton.focus();
  }

  global.PeriodicConfigDetail = { render, open, modalId: MODAL_ID };
})(window);