/* 项目周期运维配置：跨项目只读汇总演示数据。数据模拟平台定时拉取站内系统周期运维配置。 */
(function (global) {
  'use strict';

  const CYCLES = [
    { id: 'day', name: '日', type: '日例保' },
    { id: 'two-days', name: '两日', type: '日例保' },
    { id: 'week', name: '周', type: '短维保' },
    { id: 'two-weeks', name: '两周', type: '短维保' },
    { id: 'three-weeks', name: '三周', type: '短维保' },
    { id: 'month', name: '月', type: '中维保' },
    { id: 'two-months', name: '两月', type: '中维保' },
    { id: 'quarter', name: '季度', type: '中维保' },
    { id: 'half-year', name: '半年', type: '长维保' },
    { id: 'year', name: '年', type: '长维保' }
  ];

  // 与站内系统 station-maintenance.js 保持 1:1 规则口径；日、两日为固定规则。
  const RULES = {
    day: { fixed: true, days: 0, period: '入项目后按自然日', deadline: '当天24:00', generation: '当天00:00生成', fixedLeadLabel: '当天00:00生成', range: '—' },
    'two-days': { fixed: true, days: 0, period: '以入项目日期为锚点，每两日一轮', deadline: '本轮末日24:00', generation: '到期当天00:00生成', fixedLeadLabel: '0天（固定）', range: '—' },
    week: { days: 1, min: 1, max: 2, period: '自然周（周一至周日）', deadline: '周日24:00', generation: '截止前 {n} 天00:00生成', range: '1～2天' },
    'two-weeks': { days: 2, min: 1, max: 3, period: '统一周一锚点，每两周一轮', deadline: '本轮最后一个周日24:00', generation: '截止前 {n} 天00:00生成', range: '1～3天' },
    'three-weeks': { days: 2, min: 1, max: 3, period: '统一周一锚点，每三周一轮', deadline: '本轮最后一个周日24:00', generation: '截止前 {n} 天00:00生成', range: '1～3天' },
    month: { days: 3, min: 1, max: 5, period: '自然月', deadline: '月末日24:00', generation: '截止前 {n} 天00:00生成', range: '1～5天' },
    'two-months': { days: 3, min: 1, max: 5, period: '1—2月、3—4月，依此类推', deadline: '本轮第二个月末日24:00', generation: '截止前 {n} 天00:00生成', range: '1～5天' },
    quarter: { days: 7, min: 1, max: 7, period: '自然季度', deadline: '季末日24:00', generation: '截止前 {n} 天00:00生成', range: '1～7天' },
    'half-year': { days: 14, min: 1, max: 15, period: '上半年、下半年', deadline: '6月30日、12月31日24:00', generation: '截止前 {n} 天00:00生成', range: '1～15天' },
    year: { days: 30, min: 1, max: 30, period: '自然年', deadline: '12月31日24:00', generation: '截止前 {n} 天00:00生成', range: '1～30天' }
  };

  const PROJECTS = ['鸠江项目', '椒北街道', '镜湖区项目', '鸠江江北项目', '鸠江开发区项目', '嘉定研发', '陵水项目'];

  const PLANS = [
    { id: 'plan-day', name: '麒麟清扫车日常运维检查标准', models: ['麒麟清扫车'], scope: 'all', projects: [], status: 'enabled', cycles: ['day'], updatedAt: '2026-10-17 09:20' },
    { id: 'plan-week', name: '麒麟清扫车周期运维检查标准', models: ['麒麟清扫车'], scope: 'selected', projects: ['鸠江项目', '镜湖区项目'], status: 'enabled', cycles: ['week', 'quarter', 'half-year', 'year'], updatedAt: '2026-10-16 14:10' },
    { id: 'plan-water', name: '中联清洗车运维检查标准', models: ['中联清洗车'], scope: 'selected', projects: ['镜湖区项目'], status: 'disabled', statusUpdatedAt: '2026-11-20 10:00', cycles: ['two-days', 'week'], updatedAt: '2026-11-20 10:00' }
  ];

  // 豁免车辆状态两组枚举，与站内系统完全一致，不设固定排除。
  const ASSET_EXEMPT = ['待报废', '已报废', '待处置', '已处置', '调拨中', '禁用'];
  const SERVICE_EXEMPT = ['维修中', '保养中'];
  const SYNC = { source: '站内系统', at: '2026-12-10 08:30:00', status: 'partial' };

  // 平台删除检查标准后通知站内系统标记失效；原型用本机删除标记模拟通知结果。
  const DELETED_PLANS_KEY = 'vehicle-daily-maintenance-deleted-plans-v1';
  const readDeletedPlans = () => {
    try {
      const value = JSON.parse(localStorage.getItem(DELETED_PLANS_KEY) || '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch (error) {
      return {};
    }
  };
  const deletedPlanRecord = (id) => {
    const map = readDeletedPlans();
    return Object.hasOwn(map, id) ? map[id] : null;
  };
  const isPlanDeleted = (id) => !!deletedPlanRecord(id);

  const planById = (id) => PLANS.find((plan) => plan.id === id) || null;
  const cycleById = (id) => CYCLES.find((cycle) => cycle.id === id) || null;
  const planCycles = (plan) => (plan ? plan.cycles.map(cycleById).filter(Boolean) : []);
  const defaultLeadTimes = (plan) => {
    const values = {};
    (plan ? plan.cycles : []).forEach((id) => { values[id] = RULES[id] ? RULES[id].days : 0; });
    return values;
  };
  const applicablePlans = (project) => PLANS.filter((plan) => plan.scope === 'all' || (plan.projects || []).includes(project));

  function makeConfig(project, planId, overrides) {
    const plan = planById(planId);
    const config = {
      id: 'cfg-' + project + '-' + planId,
      project,
      planId,
      planName: plan.name,
      planStatus: plan.status,
      models: plan.models.slice(),
      cycles: plan.cycles.slice(),
      configName: plan.name + '任务配置',
      status: 'enabled',
      effectiveAt: '2026-10-01 00:00:00',
      invalidType: '',
      invalidAt: '',
      noWork: true, // 当天无作业任务车辆免日检（仅影响日例保）
      asset: [],
      service: SERVICE_EXEMPT.slice(),
      notes: '',
      createdBy: '李建国',
      createdAt: '2026-09-28 09:10',
      updatedBy: '李建国',
      updatedAt: '2026-12-05 10:20',
      sourceSystem: '站内系统',
      syncStatus: 'normal',
      syncAt: '2026-12-10 08:30:00',
      ...(overrides || {})
    };
    config.leadTimes = { ...defaultLeadTimes(plan), ...((overrides && overrides.leadTimes) || {}) };
    return config;
  }

  const CONFIGS = [
    makeConfig('鸠江项目', 'plan-day', {
      effectiveAt: '2026-10-01 00:00:00',
      noWork: true,
      notes: '日例保按自然日生成，无作业车辆免日检。',
      updatedBy: '李建国',
      updatedAt: '2026-12-05 10:20',
      createdAt: '2026-09-28 09:10',
      createdBy: '李建国'
    }),
    makeConfig('鸠江项目', 'plan-week', {
      effectiveAt: '2026-11-01 00:00:00',
      noWork: false,
      asset: ['待报废', '调拨中'],
      leadTimes: { week: 2, quarter: 7, 'half-year': 14, year: 30 },
      notes: '周检提前量按项目作业节奏调整为 2 天。',
      updatedBy: '李建国',
      updatedAt: '2026-12-06 15:40',
      createdAt: '2026-10-26 14:00',
      createdBy: '李建国'
    }),
    makeConfig('椒北街道', 'plan-day', {
      effectiveAt: '2026-10-08 00:00:00',
      noWork: true,
      service: [],
      notes: '本项目不豁免车辆保障状态。',
      updatedBy: '王芳',
      updatedAt: '2026-11-28 09:30',
      createdAt: '2026-10-06 10:00',
      createdBy: '王芳',
      syncStatus: 'delayed',
      syncAt: '2026-12-10 06:15:00'
    }),
    makeConfig('镜湖区项目', 'plan-day', {
      effectiveAt: '2026-10-12 00:00:00',
      noWork: true,
      asset: ['已报废'],
      notes: '日例保按自然日生成。',
      updatedBy: '周敏',
      updatedAt: '2026-12-03 16:10',
      createdAt: '2026-10-10 09:00',
      createdBy: '周敏'
    }),
    makeConfig('镜湖区项目', 'plan-week', {
      status: 'disabled',
      effectiveAt: '',
      noWork: false,
      service: ['维修中'],
      leadTimes: { week: 1, quarter: 7, 'half-year': 14, year: 30 },
      notes: '配置停用，保留历史记录。',
      updatedBy: '周敏',
      updatedAt: '2026-12-08 11:25',
      createdAt: '2026-12-02 15:30',
      createdBy: '周敏'
    }),
    makeConfig('镜湖区项目', 'plan-water', {
      status: 'invalid',
      effectiveAt: '',
      invalidType: '关联检查标准停用',
      invalidAt: '2026-11-20 10:00',
      noWork: false,
      asset: ['待处置'],
      leadTimes: { 'two-days': 0, week: 2 },
      notes: '关联检查标准已停用，配置在站内系统自动失效并保留记录。',
      updatedBy: '系统',
      updatedAt: '2026-11-20 10:00',
      createdAt: '2026-10-15 09:20',
      createdBy: '周敏'
    }),
    makeConfig('鸠江江北项目', 'plan-day', {
      effectiveAt: '2026-12-11 00:00:00',
      noWork: true,
      notes: '次日 00:00 生效，按自然日生成日例保。',
      updatedBy: '李建国',
      updatedAt: '2026-12-09 17:40',
      createdAt: '2026-10-18 09:00',
      createdBy: '李建国'
    }),
    makeConfig('鸠江开发区项目', 'plan-day', {
      status: 'disabled',
      effectiveAt: '',
      noWork: true,
      notes: '项目暂停，停止生成新任务。',
      updatedBy: '王芳',
      updatedAt: '2026-11-15 14:20',
      createdAt: '2026-10-20 10:10',
      createdBy: '王芳'
    }),
    makeConfig('嘉定研发', 'plan-day', {
      effectiveAt: '2026-10-20 00:00:00',
      noWork: false,
      asset: ['待报废'],
      notes: '研发测试车辆无论有无作业均生成日例保。',
      updatedBy: '赵磊',
      updatedAt: '2026-12-04 09:15',
      createdAt: '2026-10-18 11:00',
      createdBy: '赵磊',
      syncStatus: 'failed',
      syncAt: '2026-12-09 18:00:00'
    }),
    makeConfig('陵水项目', 'plan-day', {
      effectiveAt: '2026-10-06 00:00:00',
      noWork: true,
      notes: '系统自动分配的默认配置。',
      updatedBy: '系统',
      updatedAt: '2026-10-06 00:00',
      createdAt: '2026-10-06 00:00',
      createdBy: '系统'
    })
  ];

  const configFor = (project, planId) => CONFIGS.find((config) => config.project === project && config.planId === planId) || null;

  // 关联检查标准已删除或已停用均派生配置失效，返回失效类型、时间与说明。
  function configInvalidInfo(config) {
    if (!config) return null;
    const deleted = deletedPlanRecord(config.planId);
    if (deleted) {
      return {
        type: '关联检查标准已删除',
        at: deleted.deletedAt || config.invalidAt || '',
        reason: '关联检查标准已删除，站内系统已标记失效，不再生成新的周期运维任务，历史任务与记录保留。'
      };
    }
    const plan = planById(config.planId);
    if ((plan && plan.status === 'disabled') || config.planStatus === 'disabled') {
      return {
        type: config.invalidType || '关联检查标准停用',
        at: config.invalidAt || (plan && plan.statusUpdatedAt) || '',
        reason: '关联检查标准已停用，配置在站内系统自动转为失效且只读，检查标准恢复生效后回到停用状态。'
      };
    }
    if (config.status === 'invalid') {
      return {
        type: config.invalidType || '配置失效',
        at: config.invalidAt || '',
        reason: '该配置已在站内系统标记为失效，不再生成新的周期运维任务，历史任务与记录保留。'
      };
    }
    return null;
  }

  function configState(config) {
    if (!config) return 'disabled';
    if (configInvalidInfo(config)) return 'invalid';
    return config.status === 'enabled' ? 'enabled' : 'disabled';
  }

  function isPendingEffective(config) {
    if (!config || configState(config) !== 'enabled' || !config.effectiveAt) return false;
    const refTime = SYNC.at || config.syncAt || '';
    return !!refTime && config.effectiveAt > refTime;
  }

  function hasDailyCycle(config) {
    return !!(config && Array.isArray(config.cycles) && config.cycles.some((id) => id === 'day' || id === 'two-days'));
  }

  function noWorkText(config) {
    if (!config) return '—';
    const checked = !!config.noWork;
    if (!hasDailyCycle(config)) {
      return '当前检查标准不含日例保，此项不生效（站内设置：' + (checked ? '已勾选' : '未勾选') + '）';
    }
    return checked
      ? '当天无作业任务车辆免日检（已勾选）'
      : '当天无作业任务车辆免日检（未勾选，无作业车辆仍生成日例保）';
  }

  function noWorkShortText(config) {
    if (!config || !hasDailyCycle(config)) return '';
    return config.noWork ? '无作业免日检' : '无作业仍生成日检';
  }

  function planStatusMeta(plan, config) {
    const planId = (plan && plan.id) || (config && config.planId) || '';
    if (planId && isPlanDeleted(planId)) {
      return { code: 'deleted', label: '检查标准已删除', abnormal: true };
    }
    const status = (plan && plan.status) || (config && config.planStatus) || 'enabled';
    if (status === 'disabled') {
      return { code: 'disabled', label: '检查标准已停用', abnormal: true };
    }
    return { code: 'enabled', label: '检查标准启用中', abnormal: false };
  }

  global.PeriodicConfigData = {
    projects: PROJECTS,
    plans: PLANS,
    configs: CONFIGS,
    cycles: CYCLES,
    rules: RULES,
    assetExempt: ASSET_EXEMPT,
    serviceExempt: SERVICE_EXEMPT,
    sync: SYNC,
    planById,
    planCycles,
    applicablePlans,
    configFor,
    configInvalidInfo,
    configState,
    isPendingEffective,
    hasDailyCycle,
    noWorkText,
    noWorkShortText,
    planStatusMeta,
    isPlanDeleted,
    get deletedPlans() { return readDeletedPlans(); }
  };
})(window);
