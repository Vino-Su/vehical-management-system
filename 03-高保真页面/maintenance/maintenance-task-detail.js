/* 维护任务详情：吸顶摘要 + 一级 Tab（检查结果 / 异常处置 / 任务信息）。
   PC 端只做追溯，不提供代执行、不改结果、不改任务状态。
   检查结果不展示关键项标识、不提供关键项筛选；快照中残留的 critical 字段兼容忽略。 */
(function(){
  'use strict';
  const store=window.MaintenanceStore;
  if(document.body.dataset.page!=='task-detail')return;

  const esc=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const tag=(value,kind)=>'<span class="tag tag-'+(kind||'default')+'">'+esc(value)+'</span>';
  const cycleOf=id=>store.cycles.find(x=>x.id===id)||{id,name:'—',type:'—'};
  const STATUS_TONE={待开始:'blue',进行中:'purple',已完成:'green',逾期:'red',逾期完成:'orange',已失效:'default',已取消:'default'};
  const STAGES=[{id:'vehicle-self',name:'车辆自检',tone:'blue'},{id:'control-check',name:'控车检查',tone:'cyan'},{id:'manual',name:'人工检查',tone:'gold'},{id:'',name:'未设置检查环节',tone:'default'}];
  const SOURCE_LABEL={vehicle:'车辆自检',control:'控车检查',manual:'人工检查',batch:'批量确认'};
  const ISSUE_TONE={pending:'orange',reported:'purple',resolved:'green'};
  const ISSUE_LABEL={pending:'待处理',reported:'已报修',resolved:'已解决'};
  const REPAIR_LABEL={submitted:'已报修，待录入处置结果',repaired:'已记录修复结果',cancelled:'已取消','not-fixed':'未修复'};
  const EXEC_ITEM=x=>!!(x&&x.actionType&&x.actionType!=='检查');

  let task=null, activeTab='items', filter='all', query='', openRows=new Set(), openIssues=new Set(), collapsedGroups=new Set();

  /* 结果状态标签：与城市管家移动端结果字典保持一致（正常/异常/待定/待检查 + 来源 + 执行状态） */
  function resultState(item){
    if(item.result==='异常'&&item.executionStatus==='unable')return {label:'无法执行',tone:'red'};
    if(item.result==='异常')return {label:EXEC_ITEM(item)?'已执行 · 异常':'异常',tone:'red'};
    if(item.result==='正常'){
      if(EXEC_ITEM(item))return {label:'已执行 · 正常',tone:'green'};
      if(item.vehicleIssue)return {label:'已确认 · 正常',tone:'green'};
      if(item.resultSource==='vehicle')return {label:'正常 · 车辆',tone:'green'};
      return {label:'正常',tone:'green'};
    }
    if(item.result==='待定')return {label:'待定',tone:'orange'};
    if(item.vehicleIssue==='unreturned')return {label:'车端未返回',tone:'orange'};
    if(item.vehicleIssue==='abnormal')return {label:'车端异常',tone:'orange'};
    if(item.checkStage==='control-check')return {label:'待确认',tone:'default'};
    if(EXEC_ITEM(item))return {label:'待执行',tone:'default'};
    return {label:'待检查',tone:'default'};
  }
  // 已检查：已产生有效结果的项；待检查与待定不计入。
  const isDone_=item=>!!(item.result&&item.result!=='待定'&&item.result!=='待检查');
  const isAbnormal=item=>item.result==='异常';
  const isPending=item=>!isDone_(item)||item.result==='待定';
  // 车端异常或未返回但人工尚未确认的项，同样属于需关注范围。
  const isVehiclePending=item=>!!item.vehicleIssue&&!isDone_(item);
  const issueStatus=item=>{
    if(!item.issue)return null;
    if(item.issue.status==='resolved')return 'resolved';
    return item.repair?'reported':'pending';
  };
  const dash=v=>v===undefined||v===null||v===''?'—':v;

  /* ---------- 固定身份区 ---------- */
  function returnTab(){
    try{const key=new URLSearchParams(location.search).get('tab');return ['all','pending','running','completed','overdue','invalid','cancelled'].includes(key)?key:'pending';}catch(e){return 'pending';}
  }
  function renderIdentity(){
    const c=cycleOf(task.cycle);
    const taskName=dash(task.name||task.taskName||task.planName);
    return '<section class="td-identity">'
      +'<div class="td-identity-main">'
      +'<div class="td-identity-row"><span class="td-identity-no">'+esc(task.id)+'</span><span class="td-identity-name" title="'+esc(taskName)+'">'+esc(taskName)+'</span>'+tag(task.status,STATUS_TONE[task.status]||'default')+'</div>'
      +'<div class="td-identity-meta">'
      +'<span class="td-identity-value">车辆编号：'+esc(dash(task.iotCode))+'</span>'
      +'<span class="td-identity-value">维护类型：'+esc(c.type)+'</span>'
      +'<span class="td-identity-value">检查周期：'+esc(c.name)+'</span>'
      +'<span class="td-identity-value">截止时间：'+esc(dash(task.deadline))+'</span>'
      +'<span class="td-identity-value">归属项目：'+esc(dash(task.project))+'</span>'
      +'</div>'
      +'</div>'
      +'<div class="td-identity-actions">'
      +'<a class="btn" href="maintenance-task-list.html?tab='+encodeURIComponent(returnTab())+'">返回</a>'
      +'</div>'
      +'</section>';
  }

  /* ---------- 分区与页签计数 ---------- */
  function counts(){
    const items=task.items||[];
    const abnormal=items.filter(isAbnormal).length;
    const mediaMissing=items.filter(x=>isAbnormal(x)&&!EXEC_ITEM(x)&&!(x.mediaCount>0)).length;
    const reviewMissing=items.filter(x=>x.vehicleIssue==='abnormal'&&x.result==='正常'&&!String(x.reviewNote||'').trim()).length;
    const unresolved=items.filter(x=>isAbnormal(x)&&issueStatus(x)!=='resolved').length;
    return {total:items.length,abnormal,mediaMissing,reviewMissing,unresolved};
  }

  /* ---------- 一级 Tab ---------- */
  function renderTabs(){
    const c=counts();
    const tab=(key,label,badge,danger)=>'<button type="button" class="td-tab'+(activeTab===key?' is-active':'')+'" data-tab="'+key+'" role="tab" aria-selected="'+(activeTab===key)+'">'+label
      +(badge!=null?'<span class="td-tab-badge'+(danger?' is-danger':'')+'">'+badge+'</span>':'')+'</button>';
    return '<div class="td-tabbar" role="tablist">'
      +tab('items','检查结果',c.total)
      +tab('issues','异常处置',c.unresolved||c.mediaMissing||c.reviewMissing,c.unresolved>0)
      +tab('exec','任务信息',null)
      +'</div>';
  }

  /* ---------- 异常处置 Tab ---------- */
  const needReview=x=>x.vehicleIssue==='abnormal'&&x.result==='正常'&&!String(x.reviewNote||'').trim();
  function issueList(){
    const items=(task.items||[]).filter(x=>isAbnormal(x)||x.result==='待定'||needReview(x)||isVehiclePending(x));
    if(!items.length)return '<div class="td-empty"><h4>暂无异常与待处理事项</h4></div>';
    const rows=items.map(x=>{
      const st=issueStatus(x);
      const stLabel=st?ISSUE_LABEL[st]:needReview(x)?'待补复核说明':(x.result==='待定'?'待定':'未闭环');
      const tone=st?ISSUE_TONE[st]:'orange';
      const issue=x.issue||{};
      const repair=x.repair;
      const history=(issue.history||[]).slice().reverse().map(h=>'<li><b>'+esc(h.action)+(h.measure?' · '+esc(h.measure):'')+'</b>'
        +(h.note?'<p>'+esc(h.note)+'</p>':'')+'<small>'+esc(h.actor||'')+(h.at?' · '+esc(h.at):'')+'</small></li>').join('');
      const cells=[
        ['上报人',x.reportedBy||'—'],
        ['上报时间',x.reportedAt||'—'],
        ['现场材料',x.mediaCount?(x.mediaCount+' 份'):'待补材料'],
        ['处理措施',issue.measure||'—'],
        ['最近处置人',issue.handler||'—'],
        ['最近处置时间',issue.updatedAt||'—']
      ].map(c=>'<div><dt>'+esc(c[0])+'</dt><dd>'+esc(c[1])+'</dd></div>').join('');
      const repairBlock=repair?'<div><dt>关联报修单</dt><dd>'+esc(repair.no)+' · '+esc(REPAIR_LABEL[repair.status]||'已报修')+'</dd></div>':'';
      const expanded=openIssues.has(x.id);
      const description=x.resultNote||(needReview(x)?'车端上报异常，人工确认正常，待补复核说明。':x.vehicleIssue==='unreturned'?'车端未返回，待人工确认。':x.vehicleIssue==='abnormal'?'车端上报异常，待人工确认。':x.result==='待定'?'检查结果待定。':'—');
      // 检查项目、异常说明为长文本，单独左对齐以便阅读。
      const row='<tr data-issue="'+esc(x.id)+'">'
        +'<td class="td-left"><div class="td-issue-item">'+esc(x.part)+' · '+esc(x.name)+'</div><div class="td-cell-sub">'+esc(dash(x.system))+'</div></td>'
        +'<td class="td-left">'+esc(description)+(needReview(x)?'<div class="td-cell-sub is-warning">待补复核说明</div>':'')+'</td>'
        +'<td>'+tag(stLabel,tone)+'</td>'
        +'<td>'+esc(dash(issue.measure))+'</td>'
        +'<td>'+(repair?esc(repair.no)+'<div class="td-cell-sub">'+esc(REPAIR_LABEL[repair.status]||'已报修')+'</div>':'—')+'</td>'
        +'<td>'+esc(dash(issue.handler))+'<div class="td-cell-sub">'+esc(dash(issue.updatedAt))+'</div></td>'
        +'<td><button type="button" class="btn-link td-issue-toggle" data-issue-toggle="'+esc(x.id)+'" aria-expanded="'+expanded+'" aria-controls="issue-detail-'+esc(x.id)+'">'+(expanded?'收起':'详情')+'</button></td>'
        +'</tr>';
      if(!expanded)return row;
      return row+'<tr class="td-issue-detail" id="issue-detail-'+esc(x.id)+'"><td colspan="7"><div class="td-issue-detail-body">'
        +'<div class="td-issue-sub">检查标准：'+esc(dash(x.standard))+'</div>'
        +'<div class="td-issue-sub">检查环节：'+esc(x.checkStage?store.checkStageName(x.checkStage):'—')+' · 人工检查组：'+esc(x.manualGroupName||'—')+'</div>'
        +(x.reviewNote?'<div class="td-cell-sub">复核说明：'+esc(x.reviewNote)+'</div>':'')
        +'<dl class="td-issue-grid">'+cells+repairBlock+'</dl>'
        +(repair&&repair.description?'<div class="td-cell-sub">报修描述：'+esc(repair.description)+'</div>':'')
        +(repair&&repair.outcome?'<div class="td-cell-sub">维修反馈：'+esc(repair.outcome)+'</div>':'')
        +(issue.note?'<div class="td-cell-sub">处置说明：'+esc(issue.note)+'</div>':'')
        +(history?'<ul class="td-timeline">'+history+'</ul>':'<div class="td-cell-sub">暂无处置记录</div>')
        +'</div></td></tr>';
    }).join('');
    return '<div class="table-wrapper td-issue-list"><table class="td-issue-table" aria-label="异常与待处理事项列表"><colgroup>'
      +'<col style="width:19%"><col style="width:24%"><col style="width:10%"><col style="width:9%"><col style="width:14%"><col style="width:16%"><col style="width:8%">'
      +'</colgroup><thead><tr><th scope="col" class="td-left">检查项目</th><th scope="col" class="td-left">异常说明</th><th scope="col">处置状态</th><th scope="col">处理措施</th><th scope="col">关联报修单</th><th scope="col">最近处置人 / 时间</th><th scope="col">操作</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
  }
  function renderIssuesPanel(){
    const c=counts();
    return '<div class="td-panel" id="panel-issues">'
      +'<section class="td-section"><div class="td-section-head"><h3>异常与待处理事项</h3>'
      +'<span class="muted">异常 '+c.abnormal+' 项 · 未解决 '+c.unresolved+' 项 · 待补材料 '+c.mediaMissing+' 项 · 待补复核说明 '+c.reviewMissing+' 项</span></div>'
      +issueList()+'</section></div>';
  }

  /* ---------- 检查结果 Tab ---------- */
  const FILTERS=[{id:'all',label:'全部'},{id:'pending',label:'未完成'},{id:'abnormal',label:'异常'},{id:'unknown',label:'待定'}];
  function matchFilter(item){
    if(filter==='pending')return isPending(item);
    if(filter==='abnormal')return isAbnormal(item)||isVehiclePending(item);
    if(filter==='unknown')return item.result==='待定';
    return true;
  }
  function matchQuery(item){
    const q=query.trim().toLowerCase();
    if(!q)return true;
    return [item.part,item.name,item.standard,item.method,item.system,item.manualGroupName].join(' ').toLowerCase().indexOf(q)>=0;
  }
  const visibleItems=()=>(task.items||[]).filter(x=>matchFilter(x)&&matchQuery(x));
  function buildGroups(){
    const list=visibleItems();
    const groups=[];
    STAGES.forEach(st=>{
      const items=list.filter(x=>(x.checkStage||'')===st.id);
      if(!items.length)return;
      if(st.id==='manual'){
        const names=[];
        items.forEach(x=>{const n=x.manualGroupName||'未分组';if(names.indexOf(n)<0)names.push(n);});
        names.forEach(name=>{
          const sub=items.filter(x=>(x.manualGroupName||'未分组')===name);
          groups.push({key:st.id+'/'+name,stage:st,title:name,sub:sub,isSub:true});
        });
      }else{
        groups.push({key:st.id,stage:st,title:st.name,sub:items,isSub:false});
      }
    });
    return groups;
  }
  function itemRow(item){
    const st=resultState(item);
    const source=item.resultSource?SOURCE_LABEL[item.resultSource]:'';
    const notes=[];
    if(item.vehicleIssue==='abnormal')notes.push(item.result==='正常'?'车端异常，人工确认正常':'车端异常');
    if(item.vehicleIssue==='unreturned')notes.push('车端未返回，已转人工确认');
    if(isAbnormal(item)&&!EXEC_ITEM(item)&&!(item.mediaCount>0))notes.push('待补现场材料');
    if(item.vehicleIssue==='abnormal'&&item.result==='正常'&&!String(item.reviewNote||'').trim())notes.push('待补复核说明');
    const expanded=openRows.has(item.id);
    return '<tr data-item="'+esc(item.id)+'">'
      +'<td>'+esc(item.system)+'</td>'
      +'<td class="td-left td-part">'+esc(item.part)+'</td>'
      +'<td class="td-left">'+esc(item.name)+'</td>'
      +'<td class="td-result-cell">'+tag(st.label,st.tone)+(source?'<div class="td-cell-sub">'+esc(source)+'</div>':'')+'</td>'
      +'<td class="td-left">'+(item.resultNote?esc(item.resultNote):'<span class="td-cell-sub">—</span>')
      +(notes.length?'<div class="td-cell-sub'+(notes.some(n=>/待补/.test(n))?' is-warning':'')+'">'+esc(notes.join(' · '))+'</div>':'')+'</td>'
      +'<td><button type="button" class="btn-link td-item-toggle" data-item-toggle="'+esc(item.id)+'" aria-expanded="'+expanded+'" aria-controls="item-detail-'+esc(item.id)+'">'+(expanded?'收起':'详情')+'</button></td>'
      +'</tr>';
  }
  function expandRow(item){
    const issue=item.issue||{};
    const repair=item.repair;
    const stCol=item.checkStage?store.checkStageName(item.checkStage):'—';
    const source=item.resultSource?SOURCE_LABEL[item.resultSource]:'—';
    const execStatus=EXEC_ITEM(item)?({completed:'已执行',unable:'无法执行',pending:'待执行'}[item.executionStatus]||'—'):'—';
    const blocks=[
      ['判定标准',dash(item.standard)],
      ['操作方法',dash(item.method)],
      ['检查周期',cycleOf(item.cycle).name],
      ['动作类型',dash(item.actionType)],
      ['件号',dash(item.partNumber)],
      ['版本',dash(item.partVersion)],
      ['检查环节',stCol],
      ['人工检查组',item.manualGroupName||'—'],
      ['结果来源',source],
      ...(EXEC_ITEM(item)?[['执行状态',execStatus]]:[]),
      ['上报人',item.reportedBy||'—'],
      ['上报时间',item.reportedAt||'—'],
      ['现场材料',item.mediaCount?(item.mediaCount+' 份'):isAbnormal(item)&&!EXEC_ITEM(item)?'待补材料':'—'],
      ['复核说明',item.reviewNote||'—'],
      ['不符合标准处置动作',item.disposition||'—'],
      ['检查工具',store.tagValues(item.tools).join('、')||'—'],
      ['使用耗材',store.tagValues(item.consumables).join('、')||'—'],
      ['处理措施',issue.measure||'—'],
      ['最近处置人 / 时间',(issue.handler||'—')+(issue.updatedAt?' · '+issue.updatedAt:'')]
    ].map(b=>'<div class="td-expand-block"><div class="td-expand-label">'+esc(b[0])+'</div><div class="td-expand-value">'+esc(b[1])+'</div></div>').join('');
    const history=(issue.history||[]).slice().reverse().map(h=>'<li><b>'+esc(h.action)+(h.measure?' · '+esc(h.measure):'')+'</b>'+(h.note?'<p>'+esc(h.note)+'</p>':'')+'<small>'+esc(h.actor||'')+(h.at?' · '+esc(h.at):'')+'</small></li>').join('');
    const repairBlock=repair?'<div class="td-expand-block"><div class="td-expand-label">关联报修单</div><div class="td-expand-value">'+esc(repair.no)+' · '+esc(REPAIR_LABEL[repair.status]||'已报修')+(repair.description?'<br>'+esc(repair.description):'')+(repair.outcome?'<br>维修反馈：'+esc(repair.outcome):'')+'</div></div>':'';
    return '<tr class="td-row-expand" data-expand="'+esc(item.id)+'" id="item-detail-'+esc(item.id)+'"><td colspan="6"><div class="td-expand-panel">'+blocks+repairBlock
      +(history?'<div class="td-expand-block" style="grid-column:1/-1"><div class="td-expand-label">处置记录</div><ul class="td-timeline">'+history+'</ul></div>':'')
      +'</div></td></tr>';
  }
  function groupTable(group){
    const head='<table class="td-table"><colgroup>'
      +'<col style="width:10%"><col style="width:21%"><col style="width:19%"><col style="width:13%"><col style="width:29%"><col style="width:8%">'
      +'</colgroup><thead><tr>'
      // 部件、项目和说明为长文本，表头与对应内容均左对齐。
      +'<th scope="col">所属系统</th><th scope="col" class="td-left">检查部件</th><th scope="col" class="td-left">检查项目</th>'
      +'<th scope="col">检查结果</th><th scope="col" class="td-left">结果说明</th><th scope="col">操作</th>'
      +'</tr></thead><tbody>';
    const rows=group.sub.map(item=>{
      const main=itemRow(item);
      return main+(openRows.has(item.id)?expandRow(item):'');
    }).join('');
    // 表格外层包裹 overflow-x 容器：小屏横向滚动，宽屏不挤压列宽。
    return '<div class="table-wrapper">'+head+rows+'</tbody></table></div>';
  }
  function renderItemsPanel(){
    const list=visibleItems();
    const c=counts();
    const groups=buildGroups();
    // 筛选计数基于当前检索结果，按各筛选条件分别统计。
    const countOf={all:list.length,pending:list.filter(isPending).length,abnormal:list.filter(x=>isAbnormal(x)||isVehiclePending(x)).length,unknown:list.filter(x=>x.result==='待定').length};
    const chips=FILTERS.map(f=>'<button type="button" class="td-filter-chip'+(filter===f.id?' is-active':'')+'" data-filter="'+f.id+'">'+esc(f.label)+'<small>'+countOf[f.id]+'</small></button>').join('');
    const body=groups.length?groups.map(g=>{
      const done=g.sub.filter(isDone_).length;
      const abnormal=g.sub.filter(isAbnormal).length;
      const state=abnormal?'异常 '+abnormal:done===g.sub.length?'已完成':done?'进行中':'待检查';
      const cls=abnormal?'is-danger':done===g.sub.length?'is-done':done?'is-running':'is-none';
      const collapsed=collapsedGroups.has(g.key);
      const head='<button type="button" class="td-group-head" data-group="'+esc(g.key)+'">'
        +'<span class="td-group-title">'+tag(g.stage.name,g.stage.tone)+(g.isSub?'<span style="font-weight:400;color:var(--text-secondary)">› '+esc(g.title)+'</span>':'')+'</span>'
        +'<span class="td-group-meta">已确认 <b>'+done+'</b>/'+g.sub.length+' · 待确认 '+(g.sub.length-done)+' · '+esc(state)+' <span class="td-group-arrow">'+(collapsed?'▸':'▾')+'</span></span>'
        +'</button>';
      return '<section class="td-group">'+head+'<div class="td-group-body" data-group-body="'+esc(g.key)+'"'+(collapsed?' hidden':'')+'>'+groupTable(g)+'</div></section>';
    }).join(''):'<div class="td-empty"><h4>没有符合条件的检查项</h4></div>';
    return '<div class="td-panel" id="panel-items">'
      +'<div class="td-toolbar">'+chips
      +'<input class="td-search" id="tdSearch" type="search" value="'+esc(query)+'" placeholder="搜索部件、检查项目等" aria-label="搜索检查项">'
      +'<span class="td-toolbar-count">显示 '+list.length+' / '+c.total+' 项</span>'
      +'</div>'
      +body
      +'</div>';
  }

  /* ---------- 任务信息 Tab ---------- */
  function renderExecPanel(){
    const c=cycleOf(task.cycle),period=c.name==='—'?'—':'每'+c.name;
    const info=[['任务编号',task.id],['维护周期',period],['截止时间',task.deadline],['生成时间',task.generated],['车辆编号',task.iotCode],['车牌号',task.plate],['车型',task.model],['归属项目',task.project]];
    const exec=[['完成人',task.completedBy||'—'],['开始时间',task.startedAt||'—'],['完成时间',task.completed||'—']];
    if(task.cancelledAt)exec.push(['取消时间',task.cancelledAt],['取消人',task.cancelledBy||'—']);
    const cells=arr=>arr.map(x=>'<div class="td-info-cell"><dt>'+esc(x[0])+'</dt><dd>'+esc(dash(x[1]))+'</dd></div>').join('');
    const events=[['任务生成',task.generated]];
    if(task.startedAt)events.push(['开始执行',task.startedAt]);
    if(task.completed)events.push(['执行完成',task.completed+(task.completedBy?' · '+task.completedBy:'')]);
    if(task.cancelledAt)events.push(['任务取消',task.cancelledAt+(task.cancelledBy?' · '+task.cancelledBy:'')]);
    const timeline=events.map(e=>'<li><b>'+esc(e[0])+'</b><small>'+esc(e[1])+'</small></li>').join('');
    return '<div class="td-panel" id="panel-exec">'
      +'<section class="td-section"><div class="td-card"><div class="td-card-head"><h3>任务信息</h3></div>'
      +'<div class="td-card-body"><div class="td-info-grid">'+cells(info)+'</div></div></div></section>'
      +'<section class="td-section"><div class="td-card"><div class="td-card-head"><h3>执行信息</h3></div>'
      +'<div class="td-card-body"><div class="td-info-grid">'+cells(exec)+'</div></div></div></section>'
      +'<section class="td-section"><div class="td-card"><div class="td-card-head"><h3>执行记录</h3></div>'
      +'<div class="td-card-body"><ul class="td-timeline td-exec-timeline">'+timeline+'</ul></div></div></section>'
      +'</div>';
  }

  /* ---------- 渲染入口 ---------- */
  function render(){
    const root=document.getElementById('pageContent');
    const plan=store.get(task.planId);
    let html=renderIdentity();
    html+=renderTabs();
    html+=activeTab==='issues'?renderIssuesPanel():activeTab==='items'?renderItemsPanel():renderExecPanel();
    root.innerHTML=html;
    if(!plan){
      const name=root.querySelector('.td-identity-name');
      name.textContent+='（原检查标准已删除）';name.title=name.textContent;
    }
    bindEvents();
  }
  function bindEvents(){
    document.querySelectorAll('[data-issue-toggle]').forEach(b=>b.onclick=()=>{
      const id=b.dataset.issueToggle;
      if(openIssues.has(id))openIssues.delete(id);else openIssues.add(id);
      render();
      const button=Array.from(document.querySelectorAll('[data-issue-toggle]')).find(el=>el.dataset.issueToggle===id);
      if(button)button.focus({preventScroll:true});
    });
    document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{activeTab=b.dataset.tab;render();});
    document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;render();});
    document.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>{
      const key=b.dataset.group;
      if(collapsedGroups.has(key))collapsedGroups.delete(key);else collapsedGroups.add(key);
      render();
    });
    document.querySelectorAll('[data-item-toggle]').forEach(b=>b.onclick=()=>{
      const id=b.dataset.itemToggle;
      if(openRows.has(id))openRows.delete(id);else openRows.add(id);
      render();
      const button=Array.from(document.querySelectorAll('[data-item-toggle]')).find(el=>el.dataset.itemToggle===id);
      if(button)button.focus({preventScroll:true});
    });
    const search=document.getElementById('tdSearch');
    if(search){
      search.oninput=e=>{query=e.target.value;const pos=e.target.selectionStart;render();const next=document.getElementById('tdSearch');if(next){next.focus();next.setSelectionRange(pos,pos);}};
    }
  }

  function init(){
    Common.initLayout({basePath:'../',sidebarId:'sidebar',activeMenuId:'maintenance-task',headerId:'header',headerOptions:{showProject:true}});
    const id=new URLSearchParams(location.search).get('id');
    task=store.task(id);
    if(!task){
      document.getElementById('pageContent').innerHTML='<div class="td-empty"><h4>未找到维护任务</h4><p style="margin-top:12px"><a class="btn" href="maintenance-task-list.html?tab='+encodeURIComponent(returnTab())+'">返回台账</a></p></div>';
      return;
    }
    activeTab='items';
    render();
  }
  try{init();}catch(e){
    const target=document.getElementById('pageContent');
    if(target)target.innerHTML='<div class="td-empty"><h4>页面数据加载失败</h4><p>'+esc(e.message)+'</p></div>';
    console.error(e);
  }
})();
