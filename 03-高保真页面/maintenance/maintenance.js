/* 日常维护页面交互：列表筛选、检查标准草稿编辑、周期查看、任务只读追溯。 */
(function(){
  'use strict';
  const page=document.body.dataset.page;
  const esc=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const store=window.MaintenanceStore;
  const cycle=id=>store.cycles.find(x=>x.id===id)||{id,name:'—',type:'—'};
  const tag=(value,kind)=>`<span class="tag tag-${kind||'default'}">${esc(value)}</span>`;
  const statusTag=value=>tag(value,{待开始:'blue',进行中:'purple',已完成:'green',逾期:'red',逾期完成:'orange',已失效:'default',已取消:'default'}[value]||'default');
  const initLayout=active=>Common.initLayout({basePath:'../',sidebarId:'sidebar',activeMenuId:active,headerId:'header',headerOptions:{showProject:true}});
  function setOptions(id,items,all='全部'){const el=document.getElementById(id);if(!el)return;el.innerHTML=(all?`<option value="">${all}</option>`:'')+items.map(x=>`<option value="${esc(typeof x==='string'?x:x.id)}">${esc(typeof x==='string'?x:x.name)}</option>`).join('');}
  const planModels=p=>Array.isArray(p.models)?p.models:(p.model?[p.model]:[]);
  function projectMatch(p,q){return !q||(p.scope==='all'?true:p.projects.includes(q));}
  function planFilters(){
    setOptions('q-cycle',store.cycles);setOptions('q-model',store.models,'全部车型');setOptions('q-project',store.projects,'全部项目');
    let pageNo=1,pageSize=10,pager;
    const render=()=>{
      document.getElementById('loadError').textContent='';
      const name=document.getElementById('q-name').value.trim().toLowerCase(),model=document.getElementById('q-model').value,project=document.getElementById('q-project').value,cycleId=document.getElementById('q-cycle').value,status=document.getElementById('q-status').value;
      const all=store.all().filter(p=>(!name||p.name.toLowerCase().includes(name))&&(!model||planModels(p).includes(model))&&(!project||p.scope==='all'||(p.projects||[]).includes(project))&&(!cycleId||p.items.some(i=>i.cycle===cycleId))&&(!status||p.status===status));
      pageNo=Math.max(1,Math.min(pageNo,Math.ceil(all.length/pageSize)||1));
      const slice=all.slice((pageNo-1)*pageSize,pageNo*pageSize),body=document.getElementById('planBody');
      body.innerHTML=slice.length?slice.map(p=>{
        const cs=[...new Set(p.items.map(i=>cycle(i.cycle).name))],models=planModels(p),modelText=models.length?(models.length>1?models[0]+' 等'+models.length+'个车型':models[0]):'待完善';
        return '<tr data-plan="'+esc(p.id)+'"><td class="description-cell" title="'+esc(p.name)+'">'+esc(p.name)+'</td><td class="description-cell" title="'+esc(models.join('、')||'待完善')+'">'+esc(modelText)+'</td><td>'+(cs.map(x=>tag(x,'blue')).join(' ')||'—')+'</td><td>'+p.items.length+'</td><td>'+tag(MaintenanceLifecycle.label(p),p.status==='enabled'?'green':p.status==='draft'?'orange':'default')+'</td><td class="num">'+esc(p.createdAt||'—')+'</td><td>'+esc(p.createdBy||'—')+'</td><td class="num">'+esc(p.updatedAt||'—')+'</td><td>'+esc(p.updatedBy||'—')+'</td><td><span class="row-links"><a class="text-button" href="maintenance-plan-detail.html?id='+encodeURIComponent(p.id)+'">详情</a><a class="text-button" href="maintenance-plan-edit.html?id='+encodeURIComponent(p.id)+'">'+(p.status==='draft'?'继续完善':'编辑')+'</a>'+(p.status==='draft'?'':'<button class="text-button" type="button" data-toggle="'+esc(p.id)+'">'+(p.status==='enabled'?'停用':'恢复')+'</button>')+'<button class="text-button danger" type="button" data-delete="'+esc(p.id)+'">删除</button></span></td></tr>';
      }).join(''):'<tr><td colspan="10"><div class="empty-state"><h3>暂无检查标准</h3><div>没有匹配的数据，请调整查询条件或新增检查标准。</div></div></td></tr>';
      body.querySelectorAll('[data-toggle]').forEach(b=>b.onclick=()=>{const p=store.get(b.dataset.toggle);MaintenanceLifecycle[p.status==='enabled'?'disable':'enable'](p.id,render);});
      body.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>{
        const id=b.dataset.delete,p=store.get(id);
        if(!p)return;
        const localConfigs=store.configAll().filter(c=>c.planId===id).length;
        const siteConfigs=(window.PeriodicConfigData?.configs||[]).filter(c=>c.planId===id).length;
        const taskCount=store.tasks().filter(t=>t.planId===id).length;
        const content='<div>确认删除“'+esc(p.name)+'”吗？删除后：</div>'
          +'<div style="margin-top:8px;line-height:22px">平台存量任务配置：'+localConfigs+' 条，将标记为已失效<br>'
          +'站内系统关联配置：'+siteConfigs+' 条，将通知站内系统标记为无效<br>'
          +'已生成周期运维任务：'+taskCount+' 条，将全部保留</div>'
          +'<div style="margin-top:8px;color:var(--text-secondary)">已完成、进行中及待开始的任务均不受影响。</div>';
        Common.confirm({title:'删除检查标准',content,okText:'删除',danger:true,onOk:()=>{
          try{store.remove(id);Common.showToast('检查标准已删除，关联配置已失效','success');render();}
          catch(err){document.getElementById('loadError').textContent=err.message;}
        }});
      });
      if(!pager)pager=new Pagination({container:'pager',pageSize,pageSizeOptions:[10,20,50],onPageChange:(p,s)=>{pageNo=p;pageSize=s;render();}});
      pager.setTotal(all.length);pager.setPage(pageNo);
    };
    document.getElementById('queryForm').onsubmit=e=>{e.preventDefault();pageNo=1;render();};
    document.getElementById('resetQuery').onclick=()=>{document.getElementById('queryForm').reset();pageNo=1;render();};
    render();
  }
  function taskFilters(){
    setOptions('q-project',store.projects);
    // 状态页签与参考页一致：已完成归集逾期完成，已逾期对应任务状态“逾期”，默认待开始。
    const TABS=[{key:'all',label:'全部',statuses:null},{key:'pending',label:'待开始',statuses:['待开始']},{key:'running',label:'进行中',statuses:['进行中']},{key:'completed',label:'已完成',statuses:['已完成','逾期完成']},{key:'overdue',label:'已逾期',statuses:['逾期']},{key:'invalid',label:'已失效',statuses:['已失效']},{key:'cancelled',label:'已取消',statuses:['已取消']}];
    const tabKey=key=>TABS.some(t=>t.key===key)?key:'pending';
    const initialTab=(()=>{try{return tabKey(new URLSearchParams(location.search).get('tab'))}catch(e){return 'pending'}})();
    let activeTab=initialTab,pageNo=1,pageSize=10,pager,currentRows=[],exportRows=[],appliedFilters=null;
    const selectedIds=new Set(),checkAll=document.getElementById('checkAll'),tabsEl=document.getElementById('taskTabs');
    const setPlanOptions=()=>{
      const el=document.getElementById('q-plan');if(!el)return;
      const names=new Map();
      store.tasks().forEach(t=>{if(t.planId&&!names.has(t.planId))names.set(t.planId,t.planName||'—')});
      el.innerHTML='<option value="">全部检查标准</option>'+[...names.entries()].sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'zh-CN')).map(([id,name])=>`<option value="${esc(id)}">${esc(name)}</option>`).join('');
    };
    const syncUrl=()=>{try{const url=new URL(location.href);activeTab==='pending'?url.searchParams.delete('tab'):url.searchParams.set('tab',activeTab);history.replaceState(null,'',url)}catch(e){}};
    const updateSelectionState=()=>{
      const boxes=[...document.querySelectorAll('#taskBody .row-check')],checked=boxes.filter(b=>b.checked).length;
      checkAll.checked=boxes.length>0&&checked===boxes.length;
      checkAll.indeterminate=checked>0&&checked<boxes.length;
      document.getElementById('selectedCount').textContent=selectedIds.size;
      document.getElementById('selectionSummary').classList.toggle('visible',selectedIds.size>0);
    };
    const readFilters=()=>({
      taskNo:(document.getElementById('q-task')?.value||'').trim().toLowerCase(),
      iotCode:(document.getElementById('q-iot-code')?.value||'').trim().toLowerCase(),
      planId:document.getElementById('q-plan')?.value||'',
      project:document.getElementById('q-project')?.value||'',
      type:document.getElementById('q-type')?.value||'',
      generatedStart:document.getElementById('q-generated-start')?.value||'',
      generatedEnd:document.getElementById('q-generated-end')?.value||'',
      completedStart:document.getElementById('q-completed-start')?.value||'',
      completedEnd:document.getElementById('q-completed-end')?.value||''
    });
    // 页签计数只受已提交的查询条件影响，不受当前页签影响；未点击查询的输入不参与筛选。
    const scopedRows=()=>{
      const f=appliedFilters||readFilters();
      const completedMatches=t=>{
        if(!f.completedStart&&!f.completedEnd)return true;
        const day=String(t.completed||'').slice(0,10);
        if(!day)return false;
        return (!f.completedStart||day>=f.completedStart)&&(!f.completedEnd||day<=f.completedEnd);
      };
      return store.tasks().filter(t=>(!f.taskNo||t.id.toLowerCase().includes(f.taskNo))&&(!f.iotCode||(t.iotCode||'').toLowerCase().includes(f.iotCode))&&(!f.planId||t.planId===f.planId)&&(!f.project||t.project===f.project)&&(!f.type||cycle(t.cycle).type===f.type)&&(!f.generatedStart||t.generated.slice(0,10)>=f.generatedStart)&&(!f.generatedEnd||t.generated.slice(0,10)<=f.generatedEnd)&&completedMatches(t));
    };
    const rowsForTab=()=>{
      const tab=TABS.find(t=>t.key===activeTab)||TABS[1],rows=scopedRows();
      return tab.statuses?rows.filter(t=>tab.statuses.includes(t.status)):rows;
    };
    const renderTabs=()=>{
      const rows=scopedRows();
      tabsEl.innerHTML=TABS.map(tab=>{
        const n=tab.statuses?rows.filter(t=>tab.statuses.includes(t.status)).length:rows.length;
        return `<button type="button" role="tab" aria-selected="${activeTab===tab.key}" class="${activeTab===tab.key?'active':''}" data-task-tab="${tab.key}">${tab.label}${n?`<span class="tab-count">${n}</span>`:''}</button>`;
      }).join('');
      tabsEl.querySelectorAll('[data-task-tab]').forEach(b=>b.onclick=()=>{
        if(activeTab===b.dataset.taskTab)return;
        activeTab=b.dataset.taskTab;selectedIds.clear();pageNo=1;syncUrl();render();
      });
    };
    const render=()=>{
      renderTabs();
      const all=rowsForTab();
      currentRows=all;
      pageNo=Math.max(1,Math.min(pageNo,Math.ceil(all.length/pageSize)||1));
      const body=document.getElementById('taskBody'),slice=all.slice((pageNo-1)*pageSize,pageNo*pageSize);
      body.innerHTML=slice.length?slice.map(t=>`<tr class="${selectedIds.has(t.id)?'selected':''}"><td><input class="row-check" type="checkbox" data-id="${esc(t.id)}" aria-label="选择任务${esc(t.id)}" ${selectedIds.has(t.id)?'checked':''}></td><td class="num">${esc(t.id)}</td><td class="num">${esc(t.iotCode||'—')}</td><td>${esc(t.project)}</td><td class="description-cell">${esc(t.planName)}</td><td class="nowrap">${esc(cycle(t.cycle).type)}</td><td class="num">${esc(t.generated)}</td><td>${statusTag(t.status)}</td><td class="num">${esc(t.completed||'—')}</td><td>${esc(t.completedBy||'—')}</td><td><span class="row-links"><a class="text-button" href="maintenance-task-detail.html?id=${encodeURIComponent(t.id)}&tab=${encodeURIComponent(activeTab)}">详情</a></span></td></tr>`).join(''):`<tr><td colspan="11"><div class="empty-state"><h3>当前页签与筛选条件下暂无维护任务</h3></div></td></tr>`;
      document.getElementById('taskCount').textContent='共 '+all.length+' 条任务';
      body.querySelectorAll('.row-check').forEach(c=>c.onchange=()=>{c.checked?selectedIds.add(c.dataset.id):selectedIds.delete(c.dataset.id);c.closest('tr').classList.toggle('selected',c.checked);updateSelectionState();});
      // 页脚左侧已展示“共 N 条任务”，分页组件不再重复显示总数。
      if(!pager)pager=new Pagination({container:'pager',pageSize,pageSizeOptions:[10,20,50],showStats:false,onPageChange:(p,s)=>{pageNo=p;pageSize=s;render()}});
      pager.setTotal(all.length);pager.setPage?.(pageNo);updateSelectionState();
    };
    checkAll.onchange=()=>{document.querySelectorAll('#taskBody .row-check').forEach(c=>{c.checked=checkAll.checked;checkAll.checked?selectedIds.add(c.dataset.id):selectedIds.delete(c.dataset.id);c.closest('tr').classList.toggle('selected',checkAll.checked)});updateSelectionState();};
    document.getElementById('queryForm').onsubmit=e=>{e.preventDefault();const f=readFilters();if(f.generatedStart&&f.generatedEnd&&f.generatedStart>f.generatedEnd){Common.showToast('生成开始日期不能晚于结束日期','warning');return}if(f.completedStart&&f.completedEnd&&f.completedStart>f.completedEnd){Common.showToast('完成开始日期不能晚于完成结束日期','warning');return}appliedFilters=f;selectedIds.clear();pageNo=1;render()};
    document.getElementById('resetQuery').onclick=()=>{document.getElementById('queryForm').reset();appliedFilters=readFilters();selectedIds.clear();pageNo=1;activeTab='pending';syncUrl();render()};
    document.getElementById('clearSelectionButton').onclick=()=>{selectedIds.clear();render()};
    document.getElementById('exportButton').onclick=()=>{ListExport.run({rows:currentRows,selectedIds,currentPage:pageNo,pageSize,onExport:(rows,scope)=>{exportRows=rows;document.getElementById('exportDescription').textContent=(scope.selected?'当前页已选 ':'当前查询结果全部 ')+rows.length+' 条';document.getElementById('exportFileName').value='维护任务-'+new Date().toLocaleDateString('sv-SE')+'.csv';Common.openModal('exportModal');}})};
    document.getElementById('confirmExportButton').onclick=()=>{let name=document.getElementById('exportFileName').value.trim().replace(/[\\/:*?"<>|]/g,'_');if(!name){Common.showToast('请输入文件名','warning');return}if(!/\.csv$/i.test(name))name+='.csv';exportCSV({filename:name,headers:['任务编号','车辆编号','归属项目','检查标准','检查周期','任务类型','生成时间','任务状态','实际完成时间','完成人'],rows:exportRows.map(t=>{const c=cycle(t.cycle);return [t.id,t.iotCode||'',t.project,t.planName,c.name,c.type,t.generated,t.status,t.completed||'',t.completedBy||'']})});Common.closeModal('exportModal');Common.showToast('已导出 '+exportRows.length+' 条维护任务','success')};
    document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>Common.closeModal(b.dataset.close));
    setPlanOptions();appliedFilters=readFilters();syncUrl();render();
  }
  // 维护任务详情由独立模块承载（结论前置 + 异常优先 + 全量可达），此处不再重复实现。
  try{if(page==='plan-list'){initLayout('maintenance-plan');planFilters()}else if(page==='plan-detail')MaintenancePlan.detail();else if(page==='plan-edit')MaintenancePlan.edit();else if(page==='task-list'){initLayout('maintenance-task');taskFilters()}}catch(e){const target=document.getElementById('loadError')||document.getElementById('planErrors');if(target)target.textContent='页面数据加载失败：'+e.message;else{const alert=document.createElement('div');alert.className='form-errors';alert.setAttribute('role','alert');alert.textContent='页面数据加载失败：'+e.message;document.getElementById('pageContent')?.replaceChildren(alert);}console.error(e)}
})();
