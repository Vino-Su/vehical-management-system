/* 运维项目共用列表：系统浏览、检查环节与人工检查组编排。 */
(function (global) {
  'use strict';
  const store=global.MaintenanceStore, byId=id=>document.getElementById(id);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const stages=store.checkStages;
  const groups=plan=>[...(plan.manualGroups||[])].sort((a,b)=>a.order-b.order);
  const missing=x=>['system','part','name','standard'].some(k=>!String(x[k]||'').trim())||!store.cycles.some(c=>c.id===x.cycle)||!stages.some(s=>s.id===x.checkStage);
  const ordered=items=>[...items].sort((a,b)=>(a.groupOrder??0)-(b.groupOrder??0));
  const bucket=x=>x.checkStage==='manual'?'manual:'+(x.manualGroupId||'ungrouped'):'stage:'+(x.checkStage||'pending');
  const groupOptions=(plan,empty)=>'<option value="">'+empty+'</option>'+groups(plan).map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('');
  // 示例视频：列表与检查项弹窗共用同一会话存储、上传校验与播放弹窗；文件不写入本机存储。
  const VIDEO_LIMIT=50*1024*1024;
  const videoSession=new Map();
  const videoSize=bytes=>bytes>=1024*1024?(bytes/1048576).toFixed(1)+' MB':Math.max(1,Math.round(bytes/1024))+' KB';
  function videoDialog(item) {
    const overlay=document.createElement('div');overlay.className='modal-overlay video-modal';overlay.dataset.transient='1';
    const url=videoSession.get(item.videoId);
    overlay.innerHTML=`<div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="videoTitle"><div class="modal-header"><h3 id="videoTitle">示例视频</h3><button class="modal-close" type="button" data-video-close aria-label="关闭">×</button></div><div class="modal-body"><div class="video-meta"><strong>${esc(item.name)}</strong><span>${esc(item.videoName)}</span><span class="muted">${videoSize(item.videoSize||0)}</span></div>${url?`<video class="example-video-player" controls autoplay playsinline preload="metadata" src="${esc(url)}"></video>`:'<div class="empty-state"><div>当前会话中未找到视频文件</div><div>原型阶段视频仅在本次会话内保存，刷新页面或跨页面后需重新上传。</div></div>'}</div><div class="modal-footer"><button class="btn" type="button" data-video-close>关闭</button></div></div>`;
    overlay.querySelectorAll('[data-video-close]').forEach(button=>button.onclick=()=>Common.closeModal(overlay));
    overlay.addEventListener('modal:close',()=>overlay.querySelector('video')?.pause());
    document.body.append(overlay);Common.openModal(overlay);
  }
  const videoInput=document.createElement('input');videoInput.type='file';videoInput.accept='video/mp4,.mp4';videoInput.hidden=true;document.body.append(videoInput);
  let videoCallback=null;
  function pickVideo(callback){videoCallback=callback;videoInput.value='';videoInput.click();}
  videoInput.onchange=()=>{
    const file=videoInput.files?.[0],callback=videoCallback;videoCallback=null;
    if(!file||!callback)return;
    if(!/\.mp4$/i.test(file.name)||(file.type&&file.type!=='video/mp4')){videoInput.value='';Common.showToast('仅支持 MP4 格式的示例视频','error');return;}
    if(file.size>VIDEO_LIMIT){videoInput.value='';Common.showToast('示例视频不能超过 50 MB','error');return;}
    const videoId='video-'+store.uid();
    videoSession.set(videoId,URL.createObjectURL(file));
    videoInput.value='';
    callback({videoId,videoName:file.name,videoSize:file.size});
  };

  function groupDialog(plan,id,onDone) {
    const current=plan.manualGroups.find(g=>g.id===id);
    byId('arrangementGroupModal')?.remove();
    const overlay=document.createElement('div');overlay.id='arrangementGroupModal';overlay.className='modal-overlay arrangement-group-modal';
    overlay.dataset.transient='1';
    overlay.innerHTML=`<div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="arrangementGroupTitle"><div class="modal-header"><h3 id="arrangementGroupTitle">${current?'重命名检查组':'新建人工检查组'}</h3><button class="modal-close" type="button" data-group-close aria-label="关闭">×</button></div><form id="arrangementGroupForm" class="maintenance-form" novalidate><div class="modal-body"><div class="form-row"><label for="arrangementGroupName"><span class="required">*</span>检查组名称</label><div class="control"><input id="arrangementGroupName" autocomplete="off" placeholder="请输入检查组名称" value="${esc(current?.name||'')}"><div class="field-error" id="arrangementGroupError" role="alert"></div><p class="muted">用于移动端按组展示和统一执行，可关联不同系统的人工检查项。</p></div></div></div><div class="modal-footer"><button class="btn" type="button" data-group-close>取消</button><button class="btn btn-primary" type="submit">确定</button></div></form></div>`;
    const previousFocus=document.activeElement;
    overlay.addEventListener('modal:close',()=>previousFocus?.focus());
    overlay.querySelectorAll('[data-group-close]').forEach(b=>b.onclick=()=>Common.closeModal(overlay));
    document.body.append(overlay);
    byId('arrangementGroupForm').onsubmit=event=>{
      event.preventDefault();const name=byId('arrangementGroupName').value.trim();
      const error=!name?'请输入检查组名称':plan.manualGroups.some(g=>g.id!==id&&g.name.trim()===name)?'当前检查标准已有同名检查组，请使用其他名称':'';
      byId('arrangementGroupError').textContent=error;if(error){byId('arrangementGroupName').focus();return;}
      let group=current;
      if(group)group.name=name;else{group={id:store.uid(),name,order:Math.max(-1,...plan.manualGroups.map(g=>g.order))+1};plan.manualGroups.push(group);}
      Common.closeModal(overlay);onDone?.(group);
    };
    Common.openModal(overlay);byId('arrangementGroupName').focus();
  }

  function list(plan,editable,onEdit,onSource) {
    plan.manualGroups=plan.manualGroups||[];
    const types=['日例保','短维保','中维保','长维保'].map(name=>({id:'type-'+name,name,cycles:store.cycles.filter(c=>c.type===name)}));
    // 列宽按实际内容测算；列设置默认全部展示，检查项目与操作列锁定，其余列支持显隐与拖拽排序。
    const columns=[
      {key:'seq',label:'序号',width:60},
      {key:'stage',label:'检查环节 / 组',width:115},
      {key:'system',label:'所属系统',width:120},
      {key:'part',label:'检查部件',width:150},
      {key:'partNumber',label:'件号',width:104,headClass:'part-number-head'},
      {key:'partVersion',label:'版本',width:60},
      {key:'name',label:'检查项目',width:138,locked:true,headClass:'description-cell'},
      {key:'video',label:'示例视频',width:120,headClass:'video-cell'},
      {key:'cycle',label:'检查周期',width:88},
      {key:'standard',label:'判定标准',width:170,headClass:'description-cell'},
      {key:'actionType',label:'动作类型',width:88},
      {key:'method',label:'操作方法',width:140,headClass:'description-cell'},
      {key:'tools',label:'使用工具',width:100,headClass:'description-cell'},
      {key:'consumables',label:'耗材',width:70,headClass:'description-cell'},
      {key:'actions',label:'操作',width:editable?200:70,locked:true,fixed:'last',headClass:'item-actions'}
    ];
    const columnMap=Object.fromEntries(columns.map(col=>[col.key,col]));
    const actionColumn=columns.find(col=>col.fixed==='last');
    const defaultOrder=columns.filter(col=>col!==actionColumn).map(col=>col.key);
    let appliedOrder=[...defaultOrder],visibleColumnKeys=new Set(columns.map(col=>col.key));
    let draftOrder=[...appliedOrder],draftVisible=new Set(visibleColumnKeys);
    let renderColumns=[];
    const visibleColumns=()=>[
      ...appliedOrder.filter(key=>columnMap[key].locked||visibleColumnKeys.has(key)).map(key=>columnMap[key]),
      actionColumn
    ];
    let viewMode='cycle',active='all',groupMode='system',system='',keyword='',stage='',pendingOnly=false;
    const selected=new Set(),collapsed=new Set();let visible=[],shown=[],headingKeys=[];
    const resize=()=>byId('itemsTable').style.setProperty('--arrangement-width',Math.max(0,byId('itemsTable').clientWidth-2)+'px');
    new ResizeObserver(resize).observe(byId('itemsTable'));
    const stageOptions='<option value="">全部环节</option>'+stages.map(s=>`<option value="${s.id}">${s.name}</option>`).join('')+'<option value="pending">待设置环节</option>';
    byId('itemTools').innerHTML=`<div class="item-toolbar"><div class="item-toolbar-main"><div class="cycle-view-controls"><div id="viewModeTabs" class="view-mode-tabs" role="tablist" aria-label="检查项查看方式"><button type="button" class="view-mode-tab active" data-view-mode="cycle" role="tab" aria-selected="true">按检查周期</button><button type="button" class="view-mode-tab" data-view-mode="type" role="tab" aria-selected="false">按维保类型</button></div><div class="cycle-tabs-scroll"><div id="cycleTabs" class="cycle-tabs" role="group" aria-label="检查周期"></div></div></div>${editable?'<button class="btn btn-primary" type="button" id="addItem">＋ 新增检查项</button>':''}<button class="filter-more-toggle" type="button" id="toggleMore" aria-expanded="false" aria-controls="itemMore"><span class="filter-more-text">更多</span><span class="filter-more-badge" id="moreBadge" hidden></span><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z"/></svg></button><div class="col-setting-wrap" id="itemColSettingWrap"><button class="btn col-setting-trigger" type="button" id="itemColSettingBtn" title="列设置" aria-label="列设置" aria-haspopup="dialog" aria-expanded="false"><span class="btn-icon" aria-hidden="true">⚙</span></button><div class="col-setting-panel" id="itemColSettingPanel" role="dialog" aria-label="列设置"><div class="col-setting-title">列设置</div><div class="col-setting-hint">拖拽排序，勾选显隐；检查项目、操作固定</div><div class="col-setting-list" id="itemColSettingList"></div><div class="col-setting-actions"><button class="btn btn-sm" type="button" id="itemColSettingReset">恢复默认</button><button class="btn btn-primary btn-sm" type="button" id="itemColSettingApply">确定</button></div></div></div></div><div class="item-toolbar-extra" id="itemMore" hidden><div class="filter-group-row"><div class="filter-field filter-field-search"><label for="itemKeyword">搜索</label><input id="itemKeyword" type="search" class="filter-search-input" placeholder="搜索部件、件号或项目" aria-label="关键词"></div><div class="filter-field"><label for="itemSystem">所属系统</label><input id="itemSystem" type="search" list="systemFilterOptions" class="system-filter-input" placeholder="全部系统" autocomplete="off"><datalist id="systemFilterOptions"></datalist></div><div class="filter-field"><label for="itemStage">检查环节</label><select id="itemStage">${stageOptions}</select></div><button class="text-button" type="button" id="clearFilters">清空筛选</button></div><div class="filter-group-row"><div class="arrangement-view-controls item-group-mode"><span class="muted">分组</span><div class="view-mode-tabs" id="groupModeTabs" role="tablist" aria-label="分组方式"><button class="view-mode-tab active" type="button" role="tab" aria-selected="true" data-group-mode="system">按所属系统</button><button class="view-mode-tab" type="button" role="tab" aria-selected="false" data-group-mode="stage">按检查环节</button></div></div>${editable?'<label class="pending-filter"><input type="checkbox" id="pendingOnly">仅看待补充 <span id="pendingTotal"></span></label>':''}<div class="item-toolbar-extra-actions"><button class="text-button" type="button" id="toggleGroups">折叠全部分组</button>${editable?'<button class="text-button" type="button" id="newManualGroup" hidden>＋ 新建人工检查组</button><button class="btn" type="button" id="importItems">批量导入</button>':''}</div></div></div><p class="arrangement-note" id="arrangementNote" hidden></p>${editable?`<div class="item-batch" id="itemBatch" hidden><span id="selectedCount" aria-live="polite"></span><div class="batch-control"><select id="batchAction" aria-label="批量操作"><option value="cycle">配置检查周期</option><option value="stage">设置检查环节</option><option value="group">加入人工检查组</option><option value="ungroup">移出人工检查组</option></select><select id="batchCycle" aria-label="目标检查周期">${store.cycles.map(c=>`<option value="${c.id}">${c.name}</option>`).join('')}</select><select id="batchStage" aria-label="目标检查环节" hidden>${stages.map(s=>`<option value="${s.id}">${s.name}</option>`).join('')}</select><select id="batchGroup" aria-label="目标人工检查组" hidden></select><button class="btn" type="button" id="batchNewGroup" hidden>新建组</button><button class="btn" type="button" id="applyBatch">应用</button></div><button class="text-button" type="button" id="clearItems">清空选择</button><span class="muted" id="batchHint"></span></div>`:''}</div>`;

    // 列设置：面板内为草稿，点击“确定”后生效；检查项目、操作列为锁定列。
    const colSettingPanel=byId('itemColSettingPanel');
    function colSettingItem(col,locked){
      if(locked)return `<div class="col-setting-item is-locked" data-col="${col.key}" title="固定列，不可隐藏或拖拽排序"><span class="col-setting-lock" aria-hidden="true">🔒</span><input type="checkbox" checked disabled><span class="col-setting-name">${esc(col.label)}</span></div>`;
      return `<label class="col-setting-item" draggable="true" data-col="${col.key}"><span class="col-drag-handle" aria-hidden="true">⠿</span><input type="checkbox" data-col="${col.key}" ${draftVisible.has(col.key)?'checked':''}><span class="col-setting-name">${esc(col.label)}</span></label>`;
    }
    function bindColDrag(){
      const list=byId('itemColConfigList');if(!list)return;
      let dragged=null;
      list.addEventListener('dragstart',event=>{
        const row=event.target.closest('.col-setting-item');if(!row)return;
        dragged=row;row.classList.add('is-dragging');
        event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',row.dataset.col);
      });
      list.addEventListener('dragover',event=>{
        if(!dragged)return;event.preventDefault();
        const target=event.target.closest('.col-setting-item');if(!target||target===dragged)return;
        const rect=target.getBoundingClientRect(),insertAfter=event.clientY>rect.top+rect.height/2;
        list.insertBefore(dragged,insertAfter?target.nextSibling:target);
      });
      list.addEventListener('drop',event=>{if(dragged)event.preventDefault();});
      list.addEventListener('dragend',()=>{
        if(!dragged)return;
        dragged.classList.remove('is-dragging');dragged=null;
        draftOrder=[...list.querySelectorAll('.col-setting-item')].map(row=>row.dataset.col);
      });
    }
    function renderColSetting(){
      byId('itemColSettingList').innerHTML='<div class="col-setting-config-list" id="itemColConfigList">'+draftOrder.map(key=>colSettingItem(columnMap[key],!!columnMap[key].locked)).join('')+'</div>'+colSettingItem(actionColumn,true);
      bindColDrag();
    }
    function closeColSetting(){
      colSettingPanel.classList.remove('show');
      byId('itemColSettingBtn').setAttribute('aria-expanded','false');
    }
    function toggleColSetting(event){
      if(event)event.stopPropagation();
      if(colSettingPanel.classList.contains('show')){closeColSetting();return;}
      draftOrder=[...appliedOrder];draftVisible=new Set(visibleColumnKeys);
      renderColSetting();
      colSettingPanel.classList.add('show');
      byId('itemColSettingBtn').setAttribute('aria-expanded','true');
    }
    function applyColSetting(){
      const list=byId('itemColConfigList');
      if(list){
        draftOrder=[...list.querySelectorAll('.col-setting-item')].map(row=>row.dataset.col);
        draftVisible=new Set([...list.querySelectorAll('input[data-col]')].filter(box=>box.checked).map(box=>box.dataset.col));
      }
      appliedOrder=[...draftOrder];
      visibleColumnKeys=new Set(draftVisible);
      columns.filter(col=>col.locked).forEach(col=>visibleColumnKeys.add(col.key));
      closeColSetting();
      render();
    }
    function resetColSetting(){
      draftOrder=[...defaultOrder];
      draftVisible=new Set(columns.map(col=>col.key));
      renderColSetting();
    }
    byId('itemColSettingBtn').onclick=toggleColSetting;
    byId('itemColSettingApply').onclick=applyColSetting;
    byId('itemColSettingReset').onclick=resetColSetting;
    byId('itemColSettingList').addEventListener('change',event=>{
      const box=event.target.closest('input[data-col]');if(!box)return;
      if(box.checked)draftVisible.add(box.dataset.col);else draftVisible.delete(box.dataset.col);
    });
    // 点击面板外部或按 ESC 关闭，未点击“确定”的草稿不生效。
    document.addEventListener('click',event=>{
      const wrap=byId('itemColSettingWrap');
      if(wrap&&!wrap.contains(event.target))closeColSetting();
    });
    document.addEventListener('keydown',event=>{if(event.key==='Escape')closeColSetting();});

    const isUnfiltered=()=>active==='all'&&!system&&!keyword&&!stage&&!pendingOnly;
    const moreToggle=byId('toggleMore'),morePanel=byId('itemMore');
    const setMoreOpen=open=>{morePanel.hidden=!open;moreToggle.classList.toggle('is-expanded',open);moreToggle.setAttribute('aria-expanded',String(open));moreToggle.querySelector('.filter-more-text').textContent=open?'收起':'更多';};
    moreToggle.onclick=()=>setMoreOpen(morePanel.hidden);
    function syncMoreBadge(){const count=(keyword?1:0)+(system?1:0)+(stage?1:0)+(pendingOnly?1:0),badge=byId('moreBadge');badge.textContent=count;badge.hidden=!count;moreToggle.title=count?`更多筛选中有 ${count} 个条件生效`:'展开更多筛选与分组操作';const clear=byId('clearFilters');if(clear)clear.hidden=!count;}
    const selectedItems=()=>plan.items.filter(x=>selected.has(x.id));
    function batchState() {
      if(!editable)return;
      const action=byId('batchAction').value,items=selectedItems(),allManual=items.length>0&&items.every(x=>x.checkStage==='manual');
      byId('itemBatch').hidden=!items.length;
      byId('selectedCount').textContent=`已选 ${items.length} 项`;
      byId('batchCycle').hidden=action!=='cycle';byId('batchStage').hidden=action!=='stage';
      byId('batchGroup').hidden=action!=='group';byId('batchNewGroup').hidden=action!=='group';
      byId('applyBatch').disabled=!items.length||(['group','ungroup'].includes(action)&&!allManual);
      byId('batchHint').textContent=['group','ungroup'].includes(action)&&!allManual?'仅支持人工检查项，请先设置检查环节':'全选仅覆盖当前筛选下已展开的检查项';
      const all=byId('checkAllItems'),count=shown.filter(x=>selected.has(x.id)).length;
      if(all){all.checked=shown.length>0&&count===shown.length;all.indeterminate=count>0&&count<shown.length;all.disabled=!shown.length;}
    }
    function refreshGroupSelect() {
      if(!editable)return;const value=byId('batchGroup').value;
      byId('batchGroup').innerHTML=groupOptions(plan,'请选择检查组');
      if(plan.manualGroups.some(g=>g.id===value))byId('batchGroup').value=value;
    }
    const groupName=x=>plan.manualGroups.find(g=>g.id===x.manualGroupId)?.name||'未分组';
    const tagText=value=>{const tags=store.tagValues(value);return tags.length?tags.join('、'):'—';};
    function videoCell(x) {
      if(!x.videoId)return editable?`<button type="button" class="video-upload" data-video-upload="${esc(x.id)}" title="上传 MP4 示例视频，最大 50MB">＋ 上传视频</button>`:'—';
      const title=`${x.videoName||''}（${videoSize(x.videoSize||0)}）`;
      if(!editable)return `<button type="button" class="text-button video-play-line" data-video-play="${esc(x.id)}" title="播放：${esc(title)}">▶ ${esc(x.videoName||'播放')}</button>`;
      const head=`<div class="video-file-head"><button type="button" class="text-button" data-video-play="${esc(x.id)}" title="播放：${esc(title)}">▶ 播放</button><span class="video-file-name" title="${esc(x.videoName)}">${esc(x.videoName)}</span></div>`;
      return `<div class="video-file">${head}<div class="video-file-foot"><span class="video-file-size">${videoSize(x.videoSize)}</span><span class="video-file-actions"><button type="button" class="text-button" data-video-replace="${esc(x.id)}">替换</button><button type="button" class="text-button danger" data-video-remove="${esc(x.id)}">移除</button></span></div></div>`;
    }
    const cellText=(v,label)=>v?esc(v):`<span class="missing-value">待补充${label}</span>`;
    const cellTitle=(v,label)=>esc(v||`待补充${label}`);
    const cellRenderers={
      seq:x=>`<td class="num">${x.sourceNo||plan.items.indexOf(x)+1}</td>`,
      stage:x=>{
        const stageName=store.checkStageName(x.checkStage),group=x.checkStage==='manual'?groupName(x):'';
        const title=[stageName,group].filter(Boolean).join(' · ');
        return `<td class="stage-cell" title="${esc(title)}"><span class="stage-tag stage-${esc(x.checkStage||'pending')}">${esc(stageName)}</span>${group?`<span class="stage-group">${esc(group)}</span>`:''}</td>`;
      },
      system:x=>`<td title="${esc(x.system||'—')}">${esc(x.system)}</td>`,
      part:x=>`<td class="description-cell" title="${esc(x.part||'—')}">${esc(x.part)}</td>`,
      partNumber:x=>`<td class="part-number-cell" title="${esc(x.partNumber||'—')}">${x.partNumber?esc(x.partNumber):'—'}</td>`,
      partVersion:x=>`<td title="${esc(x.partVersion||'—')}">${x.partVersion?esc(x.partVersion):'—'}</td>`,
      name:x=>`<td class="description-cell" title="${cellTitle(x.name,'项目')}">${cellText(x.name,'项目')}</td>`,
      video:x=>`<td class="video-cell" title="${x.videoId?esc((x.videoName||'')+'（'+videoSize(x.videoSize||0)+'）'):'未上传示例视频'}">${videoCell(x)}</td>`,
      cycle:x=>{
        const name=store.cycles.find(c=>c.id===x.cycle)?.name||'—';
        return `<td title="${esc(name)}"><span class="tag tag-blue">${esc(name)}</span></td>`;
      },
      standard:x=>`<td class="description-cell" title="${cellTitle(x.standard,'标准')}">${cellText(x.standard,'标准')}</td>`,
      actionType:x=>`<td title="${esc(x.actionType||'—')}">${esc(x.actionType||'—')}</td>`,
      method:x=>`<td class="description-cell" title="${esc(x.method||'—')}">${esc(x.method||'—')}</td>`,
      tools:x=>`<td class="description-cell" title="${esc(tagText(x.tools))}">${esc(tagText(x.tools))}</td>`,
      consumables:x=>`<td class="description-cell" title="${esc(tagText(x.consumables))}">${esc(tagText(x.consumables))}</td>`,
      actions:x=>{
        const siblings=ordered(plan.items.filter(i=>bucket(i)===bucket(x))),index=siblings.findIndex(i=>i.id===x.id);
        const canSort=editable&&groupMode==='stage'&&isUnfiltered();
        const sort=canSort?`<span class="item-sort"><button class="text-button" type="button" data-move-item="${esc(x.id)}" data-direction="-1" aria-label="上移${esc(x.name)}" ${index===0?'disabled':''}>↑</button><button class="text-button" type="button" data-move-item="${esc(x.id)}" data-direction="1" aria-label="下移${esc(x.name)}" ${index===siblings.length-1?'disabled':''}>↓</button></span>`:'';
        return `<td class="item-actions"><span class="row-links">${sort}${editable?`<button type="button" class="text-button" data-edit-item="${esc(x.id)}">编辑</button><button type="button" class="text-button danger" data-remove-item="${esc(x.id)}">删除</button>`:''}${x.sourceNo?`<button type="button" class="text-button" data-source="${esc(x.id)}">详情</button>`:editable?'':'—'}</span></td>`;
      }
    };
    function row(x) {
      return `<tr data-item-row="${esc(x.id)}" class="${missing(x)?'item-incomplete':''}">${editable?`<td class="item-check-cell"><input type="checkbox" class="item-check" data-item="${esc(x.id)}" aria-label="选择${esc(x.name||'检查项')}" ${selected.has(x.id)?'checked':''}></td>`:''}${renderColumns.map(col=>cellRenderers[col.key](x)).join('')}</tr>`;
    }
    function heading(key,label,items,level=0,actions='',suffix='') {
      headingKeys.push(key);
      return `<tr class="system-heading arrangement-heading level-${level}" data-heading="${esc(key)}"><td colspan="${(editable?1:0)+renderColumns.length}"><div class="arrangement-heading-inner"><button type="button" class="group-toggle" data-collapse="${esc(key)}" aria-expanded="${!collapsed.has(key)}"><span aria-hidden="true">${collapsed.has(key)?'▸':'▾'}</span>${esc(label)}<span class="muted">${items.length} 项${suffix}</span></button>${actions?'<div class="group-actions">'+actions+'</div>':''}</div></td></tr>`;
    }
    function render() {
      const scroll=byId('itemsTable'),old={top:scroll.scrollTop,left:scroll.scrollLeft};
      renderColumns=visibleColumns();
      byId('itemTotal').textContent=plan.items.length;
      const models=Array.isArray(plan.models)?plan.models:(plan.model?[plan.model]:[]);
      byId('planSummary').innerHTML=`<span>适用车型：<strong>${esc(models.length?models.join('、'):'待完善')}</strong></span><span>检查项：<strong class="num">${plan.items.length}</strong> 项</span>`;
      byId('systemFilterOptions').innerHTML=store.getSystems().map(s=>`<option value="${esc(s)}"></option>`).join('');
      for(const [id,attribute,value] of [['viewModeTabs','viewMode',viewMode],['groupModeTabs','groupMode',groupMode]])byId(id).querySelectorAll('button').forEach(b=>{const yes=b.dataset[attribute]===value;b.classList.toggle('active',yes);b.setAttribute('aria-selected',String(yes));});
      const options=viewMode==='cycle'?[{id:'all',name:'全部'},...store.cycles]:[{id:'all',name:'全部类型'},...types];
      const count=c=>c.id==='all'?plan.items.length:plan.items.filter(x=>viewMode==='cycle'?x.cycle===c.id:c.cycles.some(y=>y.id===x.cycle)).length;
      byId('cycleTabs').innerHTML=options.map(c=>`<button type="button" class="cycle-tab ${active===c.id?'active':''}" data-filter="${esc(c.id)}" aria-pressed="${active===c.id}">${c.name}<small>${count(c)}</small></button>`).join('');
      const pendingTotal=byId('pendingTotal');if(pendingTotal)pendingTotal.textContent=plan.items.filter(missing).length;
      visible=plan.items.filter(x=>(active==='all'||(viewMode==='cycle'?x.cycle===active:types.find(t=>t.id===active)?.cycles.some(c=>c.id===x.cycle)))&&(!system||(x.system||'').toLowerCase().includes(system.toLowerCase()))&&(!keyword||[x.part,x.partNumber,x.name].some(v=>(v||'').toLowerCase().includes(keyword)))&&(!stage||(stage==='pending'?!stages.some(s=>s.id===x.checkStage):x.checkStage===stage))&&(!pendingOnly||missing(x)));
      shown=[];headingKeys=[];let body='';
      const addRows=(key,items,parentOpen=true)=>{if(parentOpen&&!collapsed.has(key)){shown.push(...items);body+=items.map(row).join('');}};
      if(groupMode==='system') {
        for(const s of [...new Set(visible.map(x=>x.system))]){const key='system:'+s,items=visible.filter(x=>x.system===s);body+=heading(key,s||'待补充系统',items);addRows(key,items);}
      } else {
        for(const s of [...stages,{id:'pending',name:'待设置环节'}]){
          const items=ordered(visible.filter(x=>s.id==='pending'?!stages.some(t=>t.id===x.checkStage):x.checkStage===s.id));
          if(!items.length&&s.id==='pending')continue;
          const key='stage:'+s.id;
          const add=editable?`<button class="text-button" type="button" data-add-stage="${s.id==='pending'?'':s.id}">＋ 添加检查项</button>`:'';
          body+=heading(key,s.name,items,0,add);
          if(collapsed.has(key))continue;
          if(s.id!=='manual'){addRows(key,items);continue;}
          for(const [index,g] of groups(plan).entries()){
            const members=items.filter(x=>x.manualGroupId===g.id),child='manual:'+g.id;
            if(!isUnfiltered()&&!members.length)continue;
            const total=plan.items.filter(x=>x.checkStage==='manual'&&x.manualGroupId===g.id).length;
            const actions=editable?`<button class="text-button" type="button" data-add-group="${esc(g.id)}">添加检查项</button><button class="text-button" type="button" data-assign-group="${esc(g.id)}">关联已有项</button><button class="text-button" type="button" data-rename-group="${esc(g.id)}">重命名</button><button class="text-button" type="button" data-move-group="${esc(g.id)}" data-direction="-1" ${!isUnfiltered()||index===0?'disabled':''}>上移</button><button class="text-button" type="button" data-move-group="${esc(g.id)}" data-direction="1" ${!isUnfiltered()||index===plan.manualGroups.length-1?'disabled':''}>下移</button><button class="text-button danger" type="button" data-dissolve-group="${esc(g.id)}">解散</button>`:'';
            body+=heading(child,g.name,members,1,actions,!isUnfiltered()?' / 组内共 '+total+' 项':'');
            addRows(child,members);
            if(!members.length&&!collapsed.has(child))body+=`<tr class="arrangement-empty"><td colspan="${(editable?1:0)+renderColumns.length}">暂无检查项${editable?'，可添加检查项或关联已有项':''}</td></tr>`;
          }
          const ungrouped=items.filter(x=>!x.manualGroupId),child='manual:ungrouped';
          if(ungrouped.length||isUnfiltered()){body+=heading(child,'未分组',ungrouped,1);addRows(child,ungrouped);}
        }
      }
      const tableColumns=renderColumns;
      const tableMinWidth=(editable?44:0)+tableColumns.reduce((sum,col)=>sum+col.width,0);
      const colgroup=(editable?'<col style="width:44px">':'')+tableColumns.map(col=>`<col style="width:${col.width}px">`).join('');
      const headCells=tableColumns.map(col=>`<th${col.headClass?` class="${col.headClass}"`:''}>${col.label}</th>`).join('');
      const table=`<div class="maintenance-table plan-items-table arrangement-table"><table style="min-width:${tableMinWidth}px"><colgroup>${colgroup}</colgroup><thead><tr>${editable?'<th class="item-check-cell"><input type="checkbox" id="checkAllItems" aria-label="全选当前筛选下已展开检查项"></th>':''}${headCells}</tr></thead><tbody>${body}</tbody></table></div>`;
      scroll.innerHTML=groupMode==='stage'||visible.length?table:'<div class="empty-state"><h3>暂无匹配的检查项</h3><div>请调整周期、环节、系统或关键词，或重置筛选条件。</div></div>';
      byId('itemRange').textContent=`筛选结果 ${visible.length} / 全部 ${plan.items.length} 项`;
      byId('itemsError').textContent=editable&&!plan.items.length?'请至少添加一个检查项':'';
      byId('toggleGroups').textContent=(headingKeys.length&&headingKeys.every(k=>collapsed.has(k))?'展开':'折叠')+'全部分组';
      byId('arrangementNote').hidden=groupMode!=='stage';
      byId('arrangementNote').textContent='移动端按检查环节、人工检查组及组内顺序展示，支持按组统一执行。'+(editable?(isUnfiltered()?' 使用上移、下移调整展示顺序。':' 当前为筛选结果；清除筛选后可调整组和组内顺序。'):'');
      if(editable)byId('newManualGroup').hidden=groupMode!=='stage';
      refreshGroupSelect();batchState();syncMoreBadge();scroll.scrollTop=old.top;scroll.scrollLeft=old.left;
      resize();
    }
    const resetView=()=>{selected.clear();collapsed.clear();render();byId('itemsTable').scrollTop=0;};
    const query=()=>{system=byId('itemSystem').value.trim();keyword=byId('itemKeyword').value.trim().toLowerCase();stage=byId('itemStage').value;resetView();};
    let keywordTimer=null;
    byId('itemKeyword').addEventListener('input',()=>{clearTimeout(keywordTimer);keywordTimer=setTimeout(query,250);});
    for(const id of ['itemSystem','itemKeyword'])byId(id).onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(keywordTimer);query();}};
    byId('itemSystem').onchange=query;byId('itemStage').onchange=query;
    const pendingToggle=byId('pendingOnly');if(pendingToggle)pendingToggle.onchange=e=>{pendingOnly=e.target.checked;e.target.closest('label').classList.toggle('is-active',pendingOnly);resetView();};
    byId('clearFilters').onclick=()=>{active='all';system='';keyword='';stage='';pendingOnly=false;byId('itemSystem').value='';byId('itemKeyword').value='';byId('itemStage').value='';if(pendingToggle){pendingToggle.checked=false;pendingToggle.closest('label').classList.remove('is-active');}resetView();};
    byId('viewModeTabs').onclick=e=>{const b=e.target.closest('[data-view-mode]');if(b){viewMode=b.dataset.viewMode;active='all';resetView();}};
    byId('groupModeTabs').onclick=e=>{const b=e.target.closest('[data-group-mode]');if(b){groupMode=b.dataset.groupMode;resetView();}};
    byId('cycleTabs').onclick=e=>{const b=e.target.closest('[data-filter]');if(b){active=b.dataset.filter;resetView();}};
    byId('toggleGroups').onclick=()=>{const expand=headingKeys.every(k=>collapsed.has(k));if(expand)collapsed.clear();else headingKeys.forEach(k=>collapsed.add(k));render();};
    const nextOrder=()=>Math.max(-1,...plan.items.map(x=>x.groupOrder??0))+1;
    function assign(items,id) {let order=nextOrder();items.forEach(x=>{if(x.manualGroupId!==id){x.manualGroupId=id;x.groupOrder=order++;}});selected.clear();render();Common.showToast('检查组已更新，保存检查标准后生效','success');}
    function assignDialog(groupId) {
      const group=plan.manualGroups.find(g=>g.id===groupId);if(!group)return;
      byId('arrangementAssignModal')?.remove();const overlay=document.createElement('div');overlay.id='arrangementAssignModal';overlay.className='modal-overlay arrangement-assign-modal';overlay.dataset.transient='1';
      const candidates=plan.items.filter(x=>x.checkStage==='manual'&&x.manualGroupId!==groupId);
      overlay.innerHTML=`<div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="assignTitle"><div class="modal-header"><h3 id="assignTitle">关联已有人工检查项</h3><button class="modal-close" type="button" data-assign-close aria-label="关闭">×</button></div><div class="modal-body"><p class="muted">目标组：${esc(group.name)}。从其他组选择的项目将移动至本组。</p><div class="assign-search"><input id="assignSearch" placeholder="搜索系统、部件或检查项目" aria-label="搜索已有检查项"></div><div id="assignCandidates">${candidates.length?candidates.map(x=>`<label class="assign-candidate" data-search="${esc([x.system,x.part,x.name].join(' ').toLowerCase())}"><input type="checkbox" value="${esc(x.id)}"><span><strong>${esc(x.name)}</strong><small>${esc(x.system)} · ${esc(x.part)} · ${esc(store.cycles.find(c=>c.id===x.cycle)?.name||'—')} · ${esc(groupName(x))}</small></span></label>`).join(''):'<div class="empty-state">暂无可关联的人工检查项</div>'}</div><div class="field-error" id="assignError" role="alert"></div></div><div class="modal-footer"><button class="btn" type="button" data-assign-close>取消</button><button class="btn btn-primary" type="button" id="assignConfirm" ${!candidates.length?'disabled':''}>关联到此组</button></div></div>`;
      document.body.append(overlay);overlay.querySelectorAll('[data-assign-close]').forEach(b=>b.onclick=()=>Common.closeModal(overlay));
      byId('assignSearch').oninput=e=>overlay.querySelectorAll('[data-search]').forEach(label=>label.hidden=!label.dataset.search.includes(e.target.value.trim().toLowerCase()));
      byId('assignConfirm').onclick=()=>{const ids=[...overlay.querySelectorAll('input[type=checkbox]:checked')].map(x=>x.value);if(!ids.length){byId('assignError').textContent='请至少选择一个检查项';return;}assign(plan.items.filter(x=>ids.includes(x.id)),groupId);Common.closeModal(overlay);};
      Common.openModal(overlay);byId('assignSearch').focus();
    }
    byId('itemsTable').onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.dataset.collapse){const key=b.dataset.collapse;collapsed.has(key)?collapsed.delete(key):collapsed.add(key);render();}
      if(b.dataset.source)onSource?.(plan.items.find(x=>x.id===b.dataset.source));
      if(b.dataset.videoPlay){const item=plan.items.find(x=>x.id===b.dataset.videoPlay);if(item)videoDialog(item);}
      if(!editable)return;
      if(b.dataset.videoUpload||b.dataset.videoReplace){
        const item=plan.items.find(x=>x.id===(b.dataset.videoUpload||b.dataset.videoReplace));
        if(item)pickVideo(meta=>{
          if(item.videoId&&videoSession.has(item.videoId))URL.revokeObjectURL(videoSession.get(item.videoId));
          Object.assign(item,meta);render();Common.showToast('示例视频已上传，保存检查标准后生效','success');
        });
      }
      if(b.dataset.videoRemove){const item=plan.items.find(x=>x.id===b.dataset.videoRemove);if(item)Common.confirm({title:'移除示例视频',content:`确认移除“${esc(item.videoName)}”？保存检查标准后生效。`,danger:true,onOk:()=>{const url=videoSession.get(item.videoId);if(url)URL.revokeObjectURL(url);videoSession.delete(item.videoId);delete item.videoId;delete item.videoName;delete item.videoSize;render();}});}
      if(b.dataset.editItem)onEdit(b.dataset.editItem);
      if(b.dataset.addStage!==undefined)onEdit(null,{checkStage:b.dataset.addStage});
      if(b.dataset.addGroup)onEdit(null,{checkStage:'manual',manualGroupId:b.dataset.addGroup});
      if(b.dataset.assignGroup)assignDialog(b.dataset.assignGroup);
      if(b.dataset.renameGroup)groupDialog(plan,b.dataset.renameGroup,render);
      if(b.dataset.dissolveGroup){const g=plan.manualGroups.find(g=>g.id===b.dataset.dissolveGroup);Common.confirm({title:'解散人工检查组',content:`确认解散“${esc(g.name)}”？组内检查项将移至人工检查的未分组区域，保存检查标准后生效。`,danger:true,onOk:()=>{plan.manualGroups=plan.manualGroups.filter(x=>x.id!==g.id);assign(plan.items.filter(x=>x.manualGroupId===g.id),'');}});}
      if(b.dataset.moveGroup&&isUnfiltered()){const sorted=groups(plan),i=sorted.findIndex(g=>g.id===b.dataset.moveGroup),j=i+Number(b.dataset.direction);if(j>=0&&j<sorted.length){[sorted[i],sorted[j]]=[sorted[j],sorted[i]];sorted.forEach((g,i)=>g.order=i);render();}}
      if(b.dataset.moveItem&&isUnfiltered()){const x=plan.items.find(x=>x.id===b.dataset.moveItem),siblings=ordered(plan.items.filter(i=>bucket(i)===bucket(x))),i=siblings.indexOf(x),j=i+Number(b.dataset.direction);if(j>=0&&j<siblings.length){[siblings[i],siblings[j]]=[siblings[j],siblings[i]];siblings.forEach((x,i)=>{x.groupOrder=i;x.stageOrder=i;});render();}}
      if(b.dataset.removeItem)Common.confirm({title:'删除检查项',content:'确认删除该检查项？保存检查标准后生效。',danger:true,onOk:()=>{plan.items=plan.items.filter(x=>x.id!==b.dataset.removeItem);selected.delete(b.dataset.removeItem);render();}});
    };
    byId('itemsTable').onchange=e=>{if(!editable)return;if(e.target.id==='checkAllItems')shown.forEach(x=>e.target.checked?selected.add(x.id):selected.delete(x.id));else if(e.target.classList.contains('item-check'))e.target.checked?selected.add(e.target.dataset.item):selected.delete(e.target.dataset.item);byId('itemsTable').querySelectorAll('.item-check').forEach(c=>c.checked=selected.has(c.dataset.item));batchState();};
    if(editable){
      byId('importItems').onclick=()=>Common.openModal('itemImportModal');
      byId('newManualGroup').onclick=()=>groupDialog(plan,null,render);
      byId('batchAction').onchange=batchState;byId('clearItems').onclick=()=>{selected.clear();batchState();byId('itemsTable').querySelectorAll('.item-check').forEach(c=>c.checked=false);};
      byId('batchNewGroup').onclick=()=>groupDialog(plan,null,g=>{render();byId('batchGroup').value=g.id;});
      byId('applyBatch').onclick=()=>{
        const items=selectedItems(),action=byId('batchAction').value;if(!items.length)return;
        if(action==='cycle'){items.forEach(x=>x.cycle=byId('batchCycle').value);selected.clear();render();Common.showToast('检查周期已更新，保存检查标准后生效','success');}
        else if(action==='stage'){
          const target=byId('batchStage').value;
          const apply=()=>{let order=nextOrder();items.forEach(x=>{if(x.checkStage!==target){x.checkStage=target;x.manualGroupId='';x.groupOrder=order++;x.stageOrder=x.groupOrder;}});selected.clear();render();Common.showToast('检查环节已更新，保存检查标准后生效','success');};
          if(items.some(x=>x.checkStage==='manual'&&x.manualGroupId&&target!=='manual'))Common.confirm({title:'变更检查环节',content:'选中项将移出当前人工检查组，确认继续？',onOk:apply});else apply();
        }else if(items.every(x=>x.checkStage==='manual')){
          const id=action==='group'?byId('batchGroup').value:'';
          if(action==='group'&&!id){Common.showToast('请选择人工检查组','warning');return;}
          const moving=items.some(x=>x.manualGroupId&&x.manualGroupId!==id);
          if(moving)Common.confirm({title:action==='group'?'移动人工检查项':'移出人工检查组',content:`确认将选中的 ${items.length} 项${action==='group'?'移入目标组':'移至未分组区域'}？`,onOk:()=>assign(items,id)});else assign(items,id);
        }
      };
    }
    render();
    return {render,locate(id){const x=plan.items.find(x=>x.id===id);if(!x)return;active='all';system='';keyword='';stage='';pendingOnly=false;byId('itemSystem').value='';byId('itemKeyword').value='';byId('itemStage').value='';if(pendingToggle){pendingToggle.checked=false;pendingToggle.closest('label').classList.remove('is-active');}resetView();const target=byId('itemsTable').querySelector(`[data-item-row="${CSS.escape(id)}"]`);target?.scrollIntoView({block:'center'});target?.classList.add('located-item');}};
  }
  async function downloadTemplate() {
    const xml=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
    const headers=['检查环节','人工检查组','所属系统','检查部件','件号','版本','检查项目','检查周期','判定标准','动作类型','操作方法','使用工具','耗材'];
    const rows=[headers,['车辆自检','','自动驾驶系统','自检模块','','A','自检状态检查','日','自检通过','检查','','',''],['控车检查','','底盘系统','制动装置','','B','制动功能检查','日','制动响应正常','检查','','',''],['人工检查','出车前外观检查','照明系统','前后灯组','','','灯具外观检查','日','灯具完好无破损','检查','目视','','']];
    const sheet='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="13" width="24" customWidth="1"/></cols><sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t>'+xml(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:M4"/><dataValidations count="1"><dataValidation type="list" allowBlank="0" showErrorMessage="1" errorTitle="检查环节无效" error="请选择车辆自检、控车检查或人工检查" sqref="A2:A1048576"><formula1>"车辆自检,控车检查,人工检查"</formula1></dataValidation></dataValidations></worksheet>';
    const zip=new JSZip();
    zip.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
    zip.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    zip.file('xl/workbook.xml','<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="检查项导入模板" sheetId="1" r:id="rId1"/></sheets></workbook>');
    zip.file('xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
    zip.file('xl/worksheets/sheet1.xml',sheet);
    const blob=await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='周期运维检查标准检查项导入模板.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    Common.showToast('导入模板已下载','success');
  }
  global.MaintenanceArrangement={list,groupDialog,groupOptions,downloadTemplate,video:{size:videoSize,dialog:videoDialog,pick:pickVideo}};
})(window);
