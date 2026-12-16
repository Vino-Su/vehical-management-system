/* 检查标准可用状态交互：任务生成由独立周期运维配置控制；原型仅保存状态，不模拟任务调度。 */
(function(global){
  'use strict';
  const store=global.MaintenanceStore;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const label=p=>({draft:'草稿',enabled:'可用',disabled:'停用'}[p.status]||'—');
  const note=p=>p.status==='enabled'?'可被周期运维配置关联':'不可新增关联';
  function status(p){return `<span class="tag tag-${p.status==='enabled'?'green':p.status==='draft'?'orange':'default'}">${label(p)}</span>${p.status==='enabled'?`<div class="muted">${esc(note(p))}</div>`:''}`;}
  function enable(id,onDone){
    const p=store.get(id);if(!p)return;
    Common.confirm({title:'恢复检查标准',content:'确认恢复“'+esc(p.name)+'”？恢复后可被新的周期运维配置关联。',okText:'确认恢复',onOk:()=>{try{store.enable(id);Common.showToast('检查标准已恢复可用','success');onDone();}catch(error){Common.showToast(error.message,'error');}}});
  }
  function disable(id,onDone){
    const p=store.get(id);if(!p)return;
    Common.confirm({title:'停用检查标准',content:'确认停用“'+esc(p.name)+'”？停用后不可新增关联或启用周期运维配置；已有启用配置继续按当前检查标准执行。如需停止生成任务，请停用对应周期运维配置。',okText:'确认停用',onOk:()=>{try{store.disable(id);Common.showToast('检查标准已停用','success');onDone();}catch(error){Common.showToast(error.message,'error');}}});
  }
  global.MaintenanceLifecycle={label,note,status,enable,disable};
})(window);
