/* 任务配置独立关联当前检查标准，维护范围、生成规则及启停。 */
(function(global){
  'use strict';
  const store=global.MaintenanceStore, byId=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const label=c=>({draft:'草稿',enabled:'启用',disabled:'停用'}[c.status]||'—');
  const tag=c=>'<span class="tag tag-'+(c.status==='enabled'?'green':c.status==='draft'?'orange':'default')+'">'+label(c)+'</span>';
  const planName=c=>store.configPlan(c)?.name||store.get(c.planId)?.name||'未关联检查标准';
  const modelText=c=>(c.models||[]).join('、')||'待完善';
  const projectText=c=>c.scope==='all'?'全部项目':(c.projects||[]).join('、')||'待完善';
  const cycleText=c=>store.cycles.filter(x=>store.configPlan(c)?.items?.some(i=>i.cycle===x.id)).map(x=>x.name).join('、')||'—';
  const detailUrl=id=>'maintenance-task-config-detail.html?id='+encodeURIComponent(id);
  const planUrl=c=>c.planId?'maintenance-plan-detail.html?id='+encodeURIComponent(c.planId):'';
  const planCell=c=>c.planId?'<a class="text-button" href="'+planUrl(c)+'">'+esc(planName(c))+'</a>':'<span class="muted">未关联检查标准</span>';
  const cells=arr=>arr.map(([k,v,span=''])=>'<div class="plan-description-item '+span+'"><dt>'+esc(k)+'</dt><dd>'+esc(v??'—')+'</dd></div>').join('');
  const activeCycles=c=>store.cycles.filter(x=>store.configPlan(c)?.items?.some(i=>i.cycle===x.id));
  function scheduleTable(c,editable=false){
    const cycles=activeCycles(c),values=store.configLeadTimes(c);
    if(!cycles.length)return '<div class="schedule-empty">请先关联检查标准，系统将按检查标准包含的检查周期展示提前量。</div>';
    return '<div class="schedule-table-scroll"><table class="schedule-table"><caption class="sr-only">各周期任务提前量与生成规则</caption><thead><tr><th scope="col">检查周期</th><th scope="col">周期与截止时间</th><th scope="col">任务提前量</th><th scope="col">可选范围</th><th scope="col">生成时间</th></tr></thead><tbody>'+cycles.map(cycle=>{
      const r=store.scheduleRules[cycle.id],value=values[cycle.id],inputId='lead-'+cycle.id;
      const control=r.fixed?'<span class="schedule-fixed">'+(cycle.id==='day'?'当天00:00生成':'0天（固定）')+'</span>':editable?'<div class="lead-input"><input id="'+inputId+'" type="number" min="'+r.min+'" max="'+r.max+'" step="1" inputmode="numeric" value="'+esc(value??'')+'" data-lead-cycle="'+cycle.id+'" aria-label="'+cycle.name+'任务提前量（天）" aria-describedby="'+inputId+'-error"><span>天</span></div><div id="'+inputId+'-error" class="field-error" role="alert"></div>':esc(value===''||value===null?'待填写':value+'天');
      return '<tr><th scope="row">'+cycle.name+'<span class="muted schedule-type">'+cycle.type+'</span></th><td class="schedule-period">'+esc(r.period)+'<span class="muted">'+esc(r.deadline)+'截止</span></td><td>'+control+'</td><td>'+(r.fixed?'—':r.min+'～'+r.max+'天')+'</td><td>'+(r.fixed?r.generation:'截止前 '+esc(value===''||value===null?'—':value)+' 天00:00生成')+'</td></tr>';
    }).join('')+'</tbody></table></div>';
  }
  function layout(){Common.initLayout({basePath:'../',sidebarId:'sidebar',activeMenuId:'maintenance-config',headerId:'header',headerOptions:{showProject:true}});}
  function unavailable(){byId('pageContent').innerHTML='<div class="empty-state"><h3>未找到维护任务配置</h3><a class="btn" href="maintenance-task-config-list.html">返回列表</a></div>';}
  function toggle(id,done){
    const c=store.configGet(id);if(!c)return;
    if(c.status==='enabled'){
      Common.confirm({title:'停用任务配置',content:'确认停用“'+esc(c.name)+'”？停用立即生效，取消待生效安排，停止生成新任务；已有任务继续执行，历史结果保留。',okText:'确认停用',onOk:()=>{try{store.configDisable(id);Common.showToast('任务配置已停用','success');done();}catch(e){Common.showToast(e.message,'error');}}});return;
    }
    byId('enableConfigModal')?.remove();
    const modal=document.createElement('div');modal.id='enableConfigModal';modal.className='modal-overlay';
    modal.innerHTML='<div class="modal-box enable-plan-modal" role="dialog" aria-modal="true" aria-labelledby="enableTitle"><div class="modal-header"><h3 id="enableTitle">启用维护任务配置</h3><button class="modal-close" type="button" aria-label="关闭">×</button></div><div class="modal-body"><p>确认启用“'+esc(c.name)+'”？请选择生效时间。</p><fieldset class="effective-options"><legend>生效时间</legend><label><input type="radio" name="effectiveMode" value="tomorrow" checked><span>次日 00:00 生效<small>从次日起按固定周期及提前量判断生成任务</small></span></label><label><input type="radio" name="effectiveMode" value="now"><span>立即生效<small>立即检查当前周期已进入执行窗口的任务，不补发往期任务</small></span></label></fieldset><div class="form-errors" role="alert" id="enableError"></div></div><div class="modal-footer"><button class="btn" type="button" data-cancel>取消</button><button class="btn btn-primary" type="button" data-confirm>确认启用</button></div></div>';
    document.body.append(modal);
    modal.querySelectorAll('.modal-close,[data-cancel]').forEach(b=>b.onclick=()=>Common.closeModal(modal));
    modal.querySelector('[data-confirm]').onclick=()=>{try{store.configEnable(id,modal.querySelector('input:checked').value);Common.closeModal(modal);Common.showToast('任务配置已启用','success');done();}catch(e){modal.querySelector('#enableError').textContent=e.message;}};
    Common.openModal(modal);
  }
  function list(){
    let page=1,size=10,pager;
    [['q-plan',store.all().map(p=>({value:p.id,label:p.name}))],['q-model',store.models],['q-project',store.projects]].forEach(([id,values])=>{
      byId(id).insertAdjacentHTML('beforeend',values.map(x=>'<option value="'+esc(x.value||x)+'">'+esc(x.label||x)+'</option>').join(''));
    });
    byId('q-plan').value=new URLSearchParams(location.search).get('planId')||'';
    const render=()=>{
      const name=byId('q-name').value.trim().toLowerCase(),plan=byId('q-plan').value,model=byId('q-model').value,project=byId('q-project').value,status=byId('q-status').value;
      const all=store.configAll().filter(c=>(!name||c.name.toLowerCase().includes(name))&&(!plan||c.planId===plan)&&(!model||c.models.includes(model))&&(!project||c.scope==='all'||c.projects.includes(project))&&(!status||c.status===status));
      page=Math.max(1,Math.min(page,Math.ceil(all.length/size)||1));
      byId('configBody').innerHTML=all.length?all.slice((page-1)*size,page*size).map(c=>'<tr><td class="description-cell">'+esc(c.name)+'</td><td class="description-cell"><a class="text-button" href="'+planUrl(c)+'">'+esc(planName(c))+'</a></td><td title="'+esc(modelText(c))+'">'+esc(c.models.length>1?c.models[0]+' 等'+c.models.length+'个车型':modelText(c))+'</td><td class="description-cell">'+esc(projectText(c))+'</td><td>'+tag(c)+'</td><td class="num">'+(c.status==='enabled'&&c.effectiveAt?esc(c.effectiveAt)+(c.effectiveAt>store.now()?'<div class="muted">待生效</div>':''):'—')+'</td><td class="num">'+esc(c.updatedAt||'—')+'</td><td><span class="row-links"><a class="text-button" href="'+detailUrl(c.id)+'">详情</a><a class="text-button" href="maintenance-task-config-edit.html?id='+encodeURIComponent(c.id)+'">'+(c.status==='draft'?'继续完善':'编辑')+'</a>'+(c.status==='draft'?'':'<button class="text-button" type="button" data-toggle="'+esc(c.id)+'">'+(c.status==='enabled'?'停用':'启用')+'</button>')+'<button class="text-button danger" type="button" data-delete="'+esc(c.id)+'">删除</button></span></td></tr>').join(''):'<tr><td colspan="8"><div class="empty-state"><h3>暂无维护任务配置</h3><div>请调整查询条件或新增配置。</div></div></td></tr>';
      byId('configBody').querySelectorAll('a[href=""]').forEach(a=>{const span=document.createElement('span');span.className='muted';span.textContent='未关联检查标准';a.replaceWith(span);});
      byId('configBody').querySelectorAll('[data-toggle]').forEach(b=>b.onclick=()=>toggle(b.dataset.toggle,render));
      byId('configBody').querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>{const c=store.configGet(b.dataset.delete);Common.confirm({title:'删除任务配置',content:'确认删除“'+esc(c.name)+'”？不再生成新任务，历史任务及生成时快照保留。',danger:true,onOk:()=>{try{store.configRemove(c.id);Common.showToast('任务配置已删除','success');render();}catch(e){byId('loadError').textContent=e.message;}}});});
      if(!pager)pager=new Pagination({container:'pager',pageSize:size,pageSizeOptions:[10,20,50],onPageChange:(p,s)=>{page=p;size=s;render();}});pager.setTotal(all.length);pager.setPage(page);
    };
    byId('queryForm').onsubmit=e=>{e.preventDefault();page=1;render();};
    byId('resetQuery').onclick=()=>{byId('queryForm').reset();page=1;render();};render();
  }
  function detail(){
    const c=store.configGet(new URLSearchParams(location.search).get('id'));if(!c){unavailable();return;}
    byId('configTitle').textContent=c.name;byId('configState').innerHTML=tag(c);
    byId('configSummary').textContent='关联检查标准：'+planName(c)+'　包含周期：'+cycleText(c);
    byId('editConfig').href='maintenance-task-config-edit.html?id='+encodeURIComponent(c.id);
    if(c.planId){const view=document.createElement('a');view.className='btn';view.href=planUrl(c);view.textContent='查看关联检查标准';byId('editConfig').before(view);}
    byId('toggleConfig').textContent=c.status==='enabled'?'停用':'启用';byId('toggleConfig').hidden=c.status==='draft';byId('toggleConfig').onclick=()=>toggle(c.id,()=>location.reload());
    byId('configInfo').innerHTML=cells([['配置名称',c.name,'wide'],['关联检查标准',planName(c),'wide'],['包含周期',cycleText(c),'wide'],['适用车型',modelText(c),'full'],['适用项目',projectText(c),'full'],['配置状态',label(c)],['生效时间',c.status==='enabled'?(c.effectiveAt+(c.effectiveAt>store.now()?'（待生效）':'')):'—','wide'],['创建人',c.createdBy],['创建时间',c.createdAt],['更新人',c.updatedBy],['更新时间',c.updatedAt],['备注',c.notes||'—','full']]);
    const readonlyOptions=options=>'<div class="check-options config-readonly-options">'+options.map(([text,checked])=>'<label><input type="checkbox" disabled'+(checked?' checked':'')+'>'+esc(text)+'</label>').join('')+'</div>';
    byId('ruleInfo').innerHTML='<div class="plan-description-item full"><dt>豁免车辆资产状态</dt><dd>'+readonlyOptions(store.exemptStatuses.map(x=>[x,c.exempt.includes(x)]))+'</dd></div>'
      +'<div class="plan-description-item full"><dt>日例保豁免</dt><dd>'+readonlyOptions([['无作业任务车辆免日检',c.noWork]])+'</dd></div>'
      +cells([['周期计算方式','固定周期，实际完成时间不改变后续周期','full'],['其他周期','按统一日历周期，以周期末为截止时间','full']]);
    byId('ruleInfo').insertAdjacentHTML('afterend','<p class="schedule-note">车辆入项目日期（日、两日）</p>');
    byId('leadTimeRules').innerHTML=scheduleTable(c);
  }
  function edit(){
    const params=new URLSearchParams(location.search),id=params.get('id'),current=store.configGet(id);
    if(id&&!current){unavailable();return;}
    const state=store.clone(current||{id:null,name:'',planId:params.get('planId')||'',models:[],scope:'all',projects:[],exempt:[],noWork:false,preTrip:false,firstBase:'入项目日期',notes:''});
    state.leadTimes=store.configLeadTimes(state);state.scheduleMode='calendar';
    const validateLeadInputs=(allowBlank=false)=>{
      let valid=true;
      byId('leadTimeRules').querySelectorAll('[data-lead-cycle]').forEach(input=>{
        const cycle=store.cycles.find(c=>c.id===input.dataset.leadCycle),r=store.scheduleRules[cycle.id],value=state.leadTimes[cycle.id];
        const invalid=!(allowBlank&&value==='')&&(!Number.isInteger(value)||value<r.min||value>r.max);
        input.setAttribute('aria-invalid',String(invalid));byId(input.id+'-error').textContent=invalid?'请输入'+r.min+'～'+r.max+'天的整数':'';if(invalid)valid=false;
      });return valid;
    };
    const renderSchedule=()=>{
      byId('leadTimeRules').innerHTML=scheduleTable(state,true);
      byId('leadTimeRules').querySelectorAll('[data-lead-cycle]').forEach(input=>input.oninput=()=>{
        const key=input.dataset.leadCycle;state.leadTimes[key]=input.value===''?'':Number(input.value);
        input.closest('tr').lastElementChild.textContent=input.value===''?'请填写提前量':'截止前 '+input.value+' 天00:00生成';
        validateLeadInputs(true);byId('formErrors').textContent='';
      });
    };
    byId('editorTitle').textContent=current?'编辑维护任务配置':'新增维护任务配置';
    byId('configState').innerHTML=current?tag(current):'';
    byId('config-name').value=state.name;byId('config-notes').value=state.notes||'';
    byId('saveDraft').hidden=false;
    byId('saveHint').textContent=current?.status==='enabled'?'正式保存保持启用；如需清空必填项或暂存修改，请保存为草稿（将停止生成新任务）。':'必填项未完成时只能保存为草稿；完整保存后为停用，需单独启用。';
    const plans=store.all().filter(p=>p.status==='enabled'||p.id===current?.planId);
    byId('planSelect').innerHTML='<option value="">请选择检查标准</option>'+plans.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+(p.status==='draft'?'（待完善）':p.status==='disabled'?'（已停用）':'')+'</option>').join('');
    byId('planSelect').value=state.planId;
    byId('planSelect').parentElement.querySelector('.muted').textContent='正式保存和启用必须关联可用检查标准；如需暂时解除关联，请保存为草稿。';
    byId('planSelect').onchange=e=>{state.planId=e.target.value;byId('planError').textContent='';renderSchedule();};
    renderSchedule();
    const modelSelect=SearchSelect.init({container:'#modelSelect',multiple:true,placeholder:'搜索并选择车型',items:store.models.map(x=>({value:x,label:x})),getValue:x=>x.value,getLabel:x=>x.label,matchText:x=>x.label,onChange:v=>{state.models=v;byId('modelError').textContent='';}});
    modelSelect.setValues(state.models);byId('modelSelect').querySelector('input')?.setAttribute('aria-labelledby','modelLabel');
    const ALL='__all__';
    const projectSelect=SearchSelect.init({container:'#projectSelect',multiple:true,placeholder:'搜索并选择项目',items:[{value:ALL,label:'全部项目'},...store.projects.map(x=>({value:x,label:x}))],getValue:x=>x.value,getLabel:x=>x.label,matchText:x=>x.label,onChange:(values,items,meta)=>{
      let next=values.slice();
      if((meta?.added||[]).includes(ALL))next=[ALL];
      else if(next.includes(ALL)&&next.length>1)next=next.filter(x=>x!==ALL);
      state.scope=next.includes(ALL)?'all':'selected';state.projects=next.includes(ALL)?[]:next;
      if(JSON.stringify(next)!==JSON.stringify(values))projectSelect.setValues(next);
      byId('projectError').textContent='';
    }});
    projectSelect.setValues(state.scope==='all'?[ALL]:state.projects);byId('projectSelect').querySelector('input')?.setAttribute('aria-labelledby','projectLabel');
    byId('exemptOptions').innerHTML=store.exemptStatuses.map(x=>'<label><input type="checkbox" value="'+esc(x)+'" '+(state.exempt.includes(x)?'checked':'')+'>'+esc(x)+'</label>').join('');
    byId('exemptOptions').onchange=()=>state.exempt=[...byId('exemptOptions').querySelectorAll('input:checked')].map(x=>x.value);
    ['noWork','preTrip'].forEach(k=>{byId(k).checked=!!state[k];byId(k).onchange=e=>state[k]=e.target.checked;});
    const cancel=()=>Common.confirm({title:'放弃本次修改？',content:'确认后将放弃未保存的任务配置。',okText:'放弃修改',onOk:()=>location.href=current?detailUrl(current.id):'maintenance-task-config-list.html'});
    byId('cancelConfig').onclick=cancel;byId('cancelConfigBottom').onclick=cancel;
    const collect=()=>{state.name=byId('config-name').value.trim();state.notes=byId('config-notes').value.trim();};
    byId('saveDraft').onclick=()=>{collect();if(!validateLeadInputs(true)){byId('formErrors').textContent='请修正任务提前量后保存草稿。';byId('leadTimeRules').querySelector('[aria-invalid="true"]')?.focus();return;}const save=()=>{try{const saved=store.configSaveDraft(state);Common.showToast('草稿已保存，未生成新任务','success');location.href=detailUrl(saved.id);}catch(e){byId('formErrors').textContent=e.message;byId('formErrors').focus();}};if(current?.status==='enabled')Common.confirm({title:'保存为草稿',content:'保存为草稿后将停止生成新维护任务，并取消尚未生效的启用安排；已生成任务及执行结果保留。确认继续吗？',okText:'确认保存草稿',onOk:save});else save();};
    byId('configForm').onsubmit=e=>{
      e.preventDefault();collect();
      byId('nameError').textContent=state.name?'':'请填写任务配置名称';byId('planError').textContent=state.planId?'':'请选择有效的检查标准';
      byId('modelError').textContent=state.models.length?'':'请至少选择一个适用车型';
      byId('projectError').textContent=state.scope==='all'||state.projects.length?'':'请至少选择一个适用项目';
      if(!validateLeadInputs()){byId('formErrors').textContent='请补全或修正任务提前量；未填写时可保存为草稿。';byId('leadTimeRules').querySelector('[aria-invalid="true"]')?.focus();return;}
      try{const saved=store.configSave(state);location.href=detailUrl(saved.id);}catch(e){byId('formErrors').textContent=e.message+'；必填项未完成时，请点击“保存为草稿”暂存。';byId('formErrors').scrollIntoView({block:'nearest'});}
    };
  }
  try{layout();const page=document.body.dataset.page;if(page==='task-config-list')list();else if(page==='task-config-detail')detail();else if(page==='task-config-edit')edit();}
  catch(e){const target=byId('loadError')||byId('formErrors');if(target)target.textContent='页面数据加载失败：'+e.message;console.error(e);}
})(window);
