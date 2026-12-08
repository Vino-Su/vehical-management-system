/* 计划详情与编辑：统一分区顺序、检查项查询/分组与完整展示、草稿统一保存。 */
(function (global) {
  'use strict';
  const store = global.MaintenanceStore;
  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const missing = x => ['system','part','name','standard'].some(key => !String(x[key] || '').trim()) || !store.cycles.some(c => c.id === x.cycle) || !store.checkStages.some(s => s.id === x.checkStage);
  const planModels = p => Array.isArray(p.models) ? p.models : (p.model ? [p.model] : []);
  const scopeText = p => p.scope === 'all' ? '全部项目' : ((p.projects || []).length ? p.projects.join('、') : '待完善');
  const partCell = x => `${esc(x.part)}${x.partNumber ? `<div class="part-number">件号：${esc(x.partNumber)}</div>` : ''}`;
  const tagCell = value => {const tags=store.tagValues(value);return tags.length?`<div class="item-tags">${tags.map(x=>`<span class="item-tag">${esc(x)}</span>`).join('')}</div>`:'—';};

  function tagEditor(key) {
    const input=byId('item-'+key),root=input.closest('.item-tag-editor'),list=root.querySelector('.item-tags');
    let values=[];
    const render=()=>{list.innerHTML=values.map((value,index)=>`<span class="item-tag"><span>${esc(value)}</span><button type="button" data-tag-index="${index}" aria-label="删除${esc(value)}">×</button></span>`).join('');};
    const commit=()=>{if(!input.value)return;values=store.tagValues([...values,input.value]);input.value='';render();};
    input.addEventListener('keydown',event=>{
      if(event.isComposing||event.keyCode===229)return;
      if(event.key==='Enter'||/^[,，;；、]$/.test(event.key)){event.preventDefault();commit();}
    });
    input.addEventListener('input',event=>{if(!event.isComposing&&/[,，;；、\r\n]/.test(input.value))commit();});
    input.addEventListener('compositionend',()=>{if(/[,，;；、\r\n]/.test(input.value))commit();});
    input.addEventListener('paste',event=>{const text=event.clipboardData?.getData('text');if(text&&/[,，;；、\r\n]/.test(text)){event.preventDefault();input.setRangeText(text.replace(/[\r\n]+/g,'；'),input.selectionStart,input.selectionEnd,'end');commit();}});
    input.addEventListener('blur',commit);
    root.querySelector('[data-add-tag]').onclick=()=>{commit();input.focus();};
    list.addEventListener('pointerdown',event=>{if(event.target.closest('[data-tag-index]'))event.preventDefault();});
    list.onclick=event=>{const button=event.target.closest('[data-tag-index]');if(button){values.splice(Number(button.dataset.tagIndex),1);render();input.focus();}};
    return {set(value){values=store.tagValues(value);input.value='';render();},get(){commit();return [...values];}};
  }
  const cycleName = id => store.cycles.find(c => c.id === id)?.name || '—';
  const option = (values, empty) => (empty ? `<option value="">${empty}</option>` : '') + values.map(x => `<option value="${esc(x.id || x)}">${esc(x.name || x)}</option>`).join('');

  function tabs() {
    const buttons = [...document.querySelectorAll('.plan-tabs [role="tab"]')];
    const activate = id => {
      buttons.forEach(button => {
        const active = button.id === id;
        button.setAttribute('aria-selected', String(active));
        button.tabIndex = active ? 0 : -1;
        byId(button.getAttribute('aria-controls')).hidden = !active;
      });
    };
    buttons.forEach(button => {
      button.onclick = () => activate(button.id);
      button.onkeydown = event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const target = event.key === 'Home' ? buttons[0] : event.key === 'End' ? buttons[1] : buttons.find(x => x !== button);
        activate(target.id); target.focus();
      };
    });
    return activate;
  }

  function summary(plan) {
    byId('itemTotal').textContent = plan.items.length;
    const models=planModels(plan);
    byId('planSummary').innerHTML=`<span>适用车型：<strong>${esc(models.length?models.join('、'):'待完善')}</strong></span><span>检查项：<strong class="num">${plan.items.length}</strong> 项</span>`;
  }

  function sourceDialog(x) {
    let overlay = byId('sourceModal');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'sourceModal'; overlay.className = 'modal-overlay';
      overlay.innerHTML = '<div class="modal-box source-modal" role="dialog" aria-modal="true" aria-labelledby="sourceTitle"><div class="modal-header"><h3 id="sourceTitle">检查项详情</h3><button class="modal-close" type="button" aria-label="关闭详情">×</button></div><div class="modal-body"><dl id="sourceInfo" class="rule-list"></dl></div><div class="modal-footer"><button class="btn" type="button">关闭</button></div></div>';
      overlay.querySelectorAll('button').forEach(b => b.onclick = () => Common.closeModal('sourceModal'));
      document.body.append(overlay);
    }
    const fields = [['清单序号', x.sourceNo], ['所属系统', x.system], ['检查部件', x.part], ['件号', x.partNumber], ['版本', x.partVersion], ['检查项目', x.name], ['原表检查周期', x.sourceCycle], ['判定标准', x.standard], ['动作类型', x.actionType], ['操作方法', x.method], ['使用工具', store.tagValues(x.tools).join('、')], ['耗材', store.tagValues(x.consumables).join('、')], ['判定人', x.judge], ['不符合标准处置动作', x.disposition], ['备注', x.sourceNotes]];
    byId('sourceInfo').innerHTML = fields.map(([name, value]) => `<div><dt>${name}</dt><dd>${esc(value || '—')}${name === '操作方法' && x.methodUrl?.startsWith('https://') ? ` <a href="${esc(x.methodUrl)}" target="_blank" rel="noopener noreferrer">查看文档 ↗</a>` : ''}</dd></div>`).join('');
    Common.openModal('sourceModal');
  }

  function itemList(plan,editable,onEdit) {
    return MaintenanceArrangement.list(plan,editable,onEdit,sourceDialog);
  }

  function init() {
    Common.initLayout({basePath:'../',sidebarId:'sidebar',activeMenuId:'maintenance-plan',headerId:'header',headerOptions:{showProject:true}});
    const id=new URLSearchParams(location.search).get('id'), plan=store.get(id);
    if(id&&!plan){byId('pageContent').innerHTML='<div class="empty-state"><h3>未找到维护计划</h3><a class="btn" href="maintenance-plan-list.html">返回列表</a></div>';return null;}
    return {id,plan};
  }

  function detail() {
    const context=init();if(!context)return;
    let p=context.plan;
    if(!p){byId('pageContent').innerHTML='<div class="empty-state"><h3>未找到维护计划</h3><a class="btn" href="maintenance-plan-list.html">返回列表</a></div>';return;}
    byId('planName').textContent=p.name;byId('editPlan').href='maintenance-plan-edit.html?id='+encodeURIComponent(p.id);
    const cells=values=>values.map(([label,value,span='',numeric=false])=>`<div class="plan-description-item ${span}"><dt>${esc(label)}</dt><dd${numeric?' class="num"':''}>${esc(value||'—')}</dd></div>`).join('');
    byId('planInfo').innerHTML=cells([['计划名称',p.name,'wide'],['计划状态',MaintenanceLifecycle.label(p)],['适用车型',planModels(p).join('、')||'待完善','full'],['适用项目',scopeText(p),'full'],['检查项数',p.items.length+' 项','',true],['创建人',p.createdBy],['创建时间',p.createdAt,'',true],['更新人',p.updatedBy],['更新时间',p.updatedAt,'',true],['备注',p.notes,'full']]);
    byId('editPlan').textContent=p.status==='draft'?'继续完善':'编辑计划';
    byId('planState').innerHTML=`<span class="tag tag-${p.status==='enabled'?'green':p.status==='draft'?'orange':'default'}">${esc(MaintenanceLifecycle.label(p))}</span>`;
    const toggle=byId('togglePlan');toggle.hidden=p.status==='draft';toggle.textContent=p.status==='enabled'?'停用':'恢复可用';toggle.onclick=()=>MaintenanceLifecycle[p.status==='enabled'?'disable':'enable'](p.id,()=>location.reload());
    const configs=store.configAll().filter(x=>x.planId===p.id);
    const configList=byId('configList');
    if(configList)configList.innerHTML=configs.length?configs.map(x=>`<div class="config-card"><div><strong>${esc(x.name)}</strong><span class="tag tag-${x.status==='enabled'?'green':x.status==='draft'?'orange':'default'}">${x.status==='enabled'?'启用':x.status==='draft'?'草稿':'停用'}</span></div><div class="muted">车型：${esc((x.models||[]).join('、')||'—')}　项目：${esc(x.scope==='all'?'全部项目':(x.projects||[]).join('、')||'—')}</div><a class="text-button" href="maintenance-task-config-detail.html?id=${encodeURIComponent(x.id)}">查看配置</a></div>`).join(''):'<div class="empty-state"><div>暂无关联任务配置</div><a class="btn btn-primary" href="maintenance-task-config-edit.html?planId='+encodeURIComponent(p.id)+'">新增任务配置</a></div>';
    tabs()('configTab');itemList(p,false);
  }

  function edit() {
    const context=init();if(!context)return;
    const current=context.plan,state=store.clone(current||{id:null,name:'',models:[],scope:'all',projects:[],items:[],manualGroups:[],notes:''});
    state.manualGroups=state.manualGroups||[];
    state.models=planModels(state);
    state.scope=state.scope==='selected'?'selected':'all';
    state.projects=Array.isArray(state.projects)?state.projects:[];
    const activate=tabs();activate('configTab');
    byId('editorTitle').textContent=current?'编辑维护计划':'新增维护计划';
    byId('backEditor').textContent=current?'返回详情':'返回列表';
    if(current)byId('planState').innerHTML=`<span class="tag tag-${current.status==='enabled'?'green':current.status==='draft'?'orange':'default'}">${esc(MaintenanceLifecycle.label(current))}</span>`;
    byId('saveDraft').hidden=!!current;
    byId('saveHint').textContent=current?'修改后直接更新当前维护计划；已生成任务保留原检查内容。':'草稿仅要求计划名称；正式保存前请补全适用车型与适用项目。';
    byId('plan-name').value=state.name;byId('plan-notes').value=state.notes;
    byId('plan-name').oninput=event=>state.name=event.target.value;
    byId('plan-notes').oninput=event=>state.notes=event.target.value;
    const modelSelect=SearchSelect.init({container:'#planModelSelect',multiple:true,placeholder:'搜索并选择车型',items:store.models.map(x=>({value:x,label:x})),getValue:x=>x.value,getLabel:x=>x.label,matchText:x=>x.label,onChange:v=>{state.models=v;byId('planModelError').textContent='';}});
    modelSelect.setValues(state.models);
    byId('planModelSelect').querySelector('input')?.setAttribute('aria-labelledby','planModelLabel');
    const ALL_PROJECTS='__all__';
    const projectSelect=SearchSelect.init({container:'#planProjectSelect',multiple:true,placeholder:'搜索并选择项目',items:[{value:ALL_PROJECTS,label:'全部项目'},...store.projects.map(x=>({value:x,label:x}))],getValue:x=>x.value,getLabel:x=>x.label,matchText:x=>x.label,onChange:(values,items,meta)=>{
      let next=values.slice();
      if((meta?.added||[]).includes(ALL_PROJECTS))next=[ALL_PROJECTS];
      else if(next.includes(ALL_PROJECTS)&&next.length>1)next=next.filter(x=>x!==ALL_PROJECTS);
      state.scope=next.includes(ALL_PROJECTS)?'all':'selected';state.projects=next.includes(ALL_PROJECTS)?[]:next;
      if(JSON.stringify(next)!==JSON.stringify(values))projectSelect.setValues(next);
      byId('planProjectError').textContent='';
    }});
    projectSelect.setValues(state.scope==='all'?[ALL_PROJECTS]:state.projects);
    byId('planProjectSelect').querySelector('input')?.setAttribute('aria-labelledby','planProjectLabel');
    const syncScope=()=>{state.models=modelSelect.getValues();const values=projectSelect.getValues();state.scope=values.includes(ALL_PROJECTS)?'all':'selected';state.projects=state.scope==='all'?[]:values;};

    let editingId=null;
    const groupInput=byId('item-group');
    const fields={checkStage:byId('item-stage'),system:byId('item-system'),part:byId('item-part'),partNumber:byId('item-partNumber'),name:byId('item-name'),cycle:byId('item-cycle'),standard:byId('item-standard'),actionType:byId('item-actionType'),method:byId('item-method')};
    const tags={tools:tagEditor('tools'),consumables:tagEditor('consumables')};
    const requiredFields=['checkStage','system','part','name','cycle','standard'];
    const renderSystemOptions=()=>{byId('systemOptions').innerHTML=store.getSystems().map(x=>`<option value="${esc(x)}"></option>`).join('');};
    fields.cycle.innerHTML=option(store.cycles);
    fields.checkStage.innerHTML=option(store.checkStages,'请选择检查环节');
    const renderItemGroups=id=>{groupInput.value=state.manualGroups.find(g=>g.id===id)?.name||'';};
    const syncItemStage=()=>{const manual=fields.checkStage.value==='manual';byId('manualGroupRow').hidden=!manual;if(!manual)groupInput.value='';if(fields.checkStage.value)document.querySelector('[data-error="checkStage"]').textContent='';};
    fields.checkStage.onchange=syncItemStage;
    const openItem=(id,defaults={})=>{
      editingId=id||null;const x=state.items.find(x=>x.id===id);
      byId('itemForm').reset();document.querySelectorAll('[data-error]').forEach(e=>e.textContent='');byId('itemDuplicateError').textContent='';
      byId('itemModalTitle').textContent=x?`编辑检查项${x.sourceNo?' · 清单第 '+x.sourceNo+' 项':''}`:'新增检查项';
      byId('itemSaveNext').hidden=!!x;
      renderSystemOptions();
      renderItemGroups(x?.manualGroupId||defaults.manualGroupId);
      if(x)Object.keys(fields).forEach(key=>fields[key].value=x[key]||'');else{fields.system.value=store.getSystems()[0]||'';fields.checkStage.value=defaults.checkStage||'';}
      syncItemStage();
      Object.keys(tags).forEach(key=>tags[key].set(x?.[key]));
      Common.openModal('itemModal');
      byId('itemModal').querySelector('.modal-body').scrollTop=0;
    };
    const list=itemList(state,true,openItem);byId('addItem').onclick=()=>openItem();
    const submitItem=continueNext=>{
      let invalid=false;const data={...state.items.find(x=>x.id===editingId)};
      Object.keys(fields).forEach(key=>{data[key]=fields[key].value.trim();const empty=requiredFields.includes(key)&&!data[key];document.querySelector(`[data-error="${key}"]`).textContent=empty?'请填写此项':'';if(empty)invalid=true;});
      Object.keys(tags).forEach(key=>data[key]=tags[key].get());
      const groupName=data.checkStage==='manual'?groupInput.value.trim():'';
      const group=groupName?state.manualGroups.find(g=>g.name.trim()===groupName):null;
      data.manualGroupId=group?.id||'';
      if(!invalid&&[...data.system].length>20){document.querySelector('[data-error="system"]').textContent='所属系统不能超过20个字符';invalid=true;}
      if(invalid){const first=requiredFields.find(key=>!data[key])||([...data.system].length>20?'system':null);if(first)fields[first].focus();return;}
      data.system=store.addSystem(data.system);
      if(state.items.some(x=>x.id!==editingId&&store.itemKey(x)===store.itemKey(data))){byId('itemDuplicateError').textContent='同一系统、部件（件号与版本）、项目和周期不可重复';return;}
      const previous=state.items.find(x=>x.id===editingId);
      const applyItem=()=>{
      // 检查项校验通过后才归组，取消或校验失败不会产生空组。
      if(groupName&&!group){const created={id:store.uid(),name:groupName,order:Math.max(-1,...state.manualGroups.map(g=>g.order))+1};state.manualGroups.push(created);data.manualGroupId=created.id;}
      if(!previous||previous.checkStage!==data.checkStage||previous.manualGroupId!==data.manualGroupId){data.groupOrder=Math.max(-1,...state.items.map(x=>x.groupOrder??0))+1;data.stageOrder=data.groupOrder;}
      if(editingId)state.items=state.items.map(x=>x.id===editingId?{...data,id:editingId}:x);else state.items.push({...data,id:store.uid()});
      list.render();
      if(!continueNext||editingId){Common.closeModal('itemModal');return;}
      byId('itemForm').reset();document.querySelectorAll('[data-error]').forEach(e=>e.textContent='');byId('itemDuplicateError').textContent='';
      fields.system.value=data.system;fields.cycle.value=data.cycle;fields.checkStage.value=data.checkStage;renderItemGroups(data.manualGroupId);syncItemStage();renderSystemOptions();fields.part.focus();
      Object.values(tags).forEach(editor=>editor.set([]));
      Common.showToast('检查项已添加，可继续新增','success');
      };
      if(previous?.checkStage==='manual'&&previous.manualGroupId&&data.checkStage!=='manual')Common.confirm({title:'变更检查环节',content:'该检查项将移出当前人工检查组，确认继续？',onOk:applyItem});
      else applyItem();
    };
    byId('itemForm').onsubmit=event=>{event.preventDefault();submitItem(false);};
    byId('itemSaveNext').onclick=()=>submitItem(true);
    // 检查项批量导入：原型阶段仅验证上传交互，不解析文件内容。
    const importModal=byId('itemImportModal'),importInput=byId('importFileInput'),uploadZone=byId('importUploadZone');
    let importFile=null;
    const resetImport=()=>{
      importFile=null;importInput.value='';byId('importFileName').textContent='';byId('importFileSize').textContent='';
      byId('importFileInfo').hidden=true;uploadZone.hidden=false;uploadZone.classList.remove('dragover');
    };
    const setImportFile=file=>{
      if(!file)return;
      if(!/\.xlsx$/i.test(file.name)){Common.showToast('仅支持 .xlsx 格式文件','error');importInput.value='';return;}
      importFile=file;byId('importFileName').textContent=file.name;byId('importFileSize').textContent=(file.size/1024).toFixed(1)+' KB';
      byId('importFileInfo').hidden=false;uploadZone.hidden=true;
    };
    uploadZone.onclick=()=>importInput.click();
    uploadZone.addEventListener('dragover',event=>{event.preventDefault();uploadZone.classList.add('dragover');});
    uploadZone.addEventListener('dragleave',()=>uploadZone.classList.remove('dragover'));
    uploadZone.addEventListener('drop',event=>{event.preventDefault();uploadZone.classList.remove('dragover');setImportFile(event.dataTransfer.files[0]);});
    importInput.onchange=()=>setImportFile(importInput.files[0]);
    byId('importFileRemove').onclick=resetImport;
    document.querySelectorAll('[data-import-close]').forEach(button=>button.onclick=()=>Common.closeModal('itemImportModal'));
    document.querySelector('[data-import-template]').onclick=()=>MaintenanceArrangement.downloadTemplate().catch(()=>Common.showToast('模板下载失败，请重试','error'));
    byId('importConfirm').onclick=()=>{
      if(!importFile){Common.showToast('请先选择要导入的文件','warning');return;}
      Common.showToast('导入成功','success');Common.closeModal('itemImportModal');
    };
    importModal.addEventListener('modal:close',resetImport);
    const cancel=()=>Common.confirm({title:'放弃本次修改？',content:'确认后将放弃未保存的计划内容和检查项。',okText:'放弃修改',onOk:()=>location.href=current?'maintenance-plan-detail.html?id='+encodeURIComponent(current.id):'maintenance-plan-list.html'});
    byId('backEditor').onclick=cancel;byId('cancelEditor').onclick=cancel;
    byId('saveDraft').onclick=()=>{
      state.name=byId('plan-name').value.trim();state.notes=byId('plan-notes').value.trim();syncScope();
      byId('planModelError').textContent='';byId('planProjectError').textContent='';
      if(!state.name){activate('configTab');byId('nameError').textContent='保存草稿前请填写计划名称';byId('plan-name').focus();return;}
      try{const saved=store.saveDraft(state);Common.showToast('草稿已保存，不生成任务','success');location.href='maintenance-plan-detail.html?id='+encodeURIComponent(saved.id);}catch(error){byId('planErrors').textContent=error.message;byId('planErrors').focus();}
    };
    byId('planForm').onsubmit=event=>{
      event.preventDefault();state.name=byId('plan-name').value.trim();state.notes=byId('plan-notes').value.trim();syncScope();
      const errors=store.validate(state), firstMissing=state.items.find(missing), duplicateKeys=new Set();
      const duplicate=state.items.find(x=>{const key=store.itemKey(x);if(duplicateKeys.has(key))return true;duplicateKeys.add(key);return false;});
      const modelsMissing=!state.models.length, projectsMissing=state.scope==='selected'&&!state.projects.length;
      byId('nameError').textContent=state.name?'':'请填写计划名称';
      byId('planModelError').textContent=modelsMissing?'请至少选择一个适用车型':'';
      byId('planProjectError').textContent=projectsMissing?'请至少选择一个适用项目':'';
      byId('planErrors').innerHTML=errors.map(x=>`<div>${esc(x)}</div>`).join('');
      if(errors.length){
        if(!state.name||modelsMissing||projectsMissing){
          activate('configTab');
          if(!state.name)byId('plan-name').focus();
          else if(modelsMissing)byId('planModelSelect').querySelector('input')?.focus();
          else byId('planProjectSelect').querySelector('input')?.focus();
        }
        else {activate('itemsTab');if(firstMissing||duplicate)list.locate((firstMissing||duplicate).id);byId('planErrors').focus();}
        return;
      }
      try{const saved=store.save(state);Common.showToast('维护计划保存成功','success');location.href='maintenance-plan-detail.html?id='+encodeURIComponent(saved.id);}
      catch(error){byId('planErrors').textContent=error.message;byId('planErrors').focus();}
    };
  }
  global.MaintenancePlan={detail,edit};
})(window);
