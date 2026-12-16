/* 本模块独立的原型存储；检查标准与任务取消记录本机持久化，不模拟后台调度和小程序提交。 */
(function(global){
  'use strict';
  const KEY='vehicle-daily-maintenance-v1';
  const cycles=[{id:'day',name:'日',type:'日例保'},{id:'two-days',name:'两日',type:'日例保'},{id:'week',name:'周',type:'短维保'},{id:'two-weeks',name:'两周',type:'短维保'},{id:'three-weeks',name:'三周',type:'短维保'},{id:'month',name:'月',type:'中维保'},{id:'two-months',name:'两月',type:'中维保'},{id:'quarter',name:'季度',type:'中维保'},{id:'half-year',name:'半年',type:'长维保'},{id:'year',name:'年',type:'长维保'}];
  const checkStages=[{id:'vehicle-self',name:'车辆自检',tone:'blue'},{id:'control-check',name:'控车检查',tone:'cyan'},{id:'manual',name:'人工检查',tone:'gold'}];
  const checkStageName=id=>checkStages.find(x=>x.id===id)?.name||'待设置';
  // 提前量以截止边界（周期末日24:00）倒推；日、两日使用固定生成规则。
  const scheduleRules={
    day:{days:0,fixed:true,period:'入项目后按自然日',deadline:'当天24:00',generation:'当天00:00生成'},
    'two-days':{days:0,fixed:true,period:'以入项目日期为锚点，每两日一轮',deadline:'本轮末日24:00',generation:'到期当天00:00生成'},
    week:{days:1,min:1,max:2,period:'自然周（周一至周日）',deadline:'周日24:00'},
    'two-weeks':{days:2,min:1,max:3,period:'统一周一锚点，连续每两周一轮',deadline:'本轮最后一个周日24:00'},
    'three-weeks':{days:2,min:1,max:3,period:'统一周一锚点，连续每三周一轮',deadline:'本轮最后一个周日24:00'},
    month:{days:3,min:1,max:5,period:'自然月',deadline:'月末日24:00'},
    'two-months':{days:3,min:1,max:5,period:'1—2月、3—4月，依此类推',deadline:'本轮第二个月末日24:00'},
    quarter:{days:7,min:1,max:7,period:'自然季度',deadline:'季末日24:00'},
    'half-year':{days:14,min:1,max:15,period:'上半年、下半年',deadline:'6月30日、12月31日24:00'},
    year:{days:30,min:1,max:30,period:'自然年',deadline:'12月31日24:00'}
  };
  const leadTimeDefaults=()=>Object.fromEntries(cycles.map(c=>[c.id,scheduleRules[c.id].days]));
  const configLeadTimes=c=>({...leadTimeDefaults(),...(c.leadTimes||{})});
  function validateLeadTimes(config,source,allowBlank=false){
    const values=configLeadTimes(config),errors=[];
    cycles.filter(c=>source?.items?.some(i=>i.cycle===c.id)).forEach(c=>{
      const rule=scheduleRules[c.id],value=values[c.id];
      if(allowBlank&&(value===''||value===null)&&!rule.fixed)return;
      if(rule.fixed){if(value!==rule.days)errors.push(c.name+'提前量为固定值，不可修改');}
      else if(!Number.isInteger(value)||value<rule.min||value>rule.max)errors.push(c.name+'提前量须为'+rule.min+'～'+rule.max+'天的整数');
    });
    return errors;
  }
  // 所属系统：基础选项来自来源清单，自定义系统进入本机选项池后跨检查标准复用。
  const baseSystems=['底盘系统','边刷系统','滚刷系统','水路系统','电气系统','白车身系统','照明系统','自动驾驶系统','整车','三轮线控底盘','侧抽式换电系统'];
  const systemStorageKey='vehicle-maintenance-custom-systems-v1';
  const normalizeSystem=value=>String(value??'').replace(/　/g,' ').replace(/[​-‍﻿]/g,'').trim().replace(/\s+/g,' ');
  function readCustomSystems(){try{const value=JSON.parse(localStorage.getItem(systemStorageKey)||'[]');return Array.isArray(value)?value.map(normalizeSystem).filter(Boolean):[];}catch{return [];}}
  const getSystems=()=>[...new Set([...baseSystems,...readCustomSystems()])];
  function addSystem(value){
    const name=normalizeSystem(value);if(!name)return '';
    if([...name].length>20)throw new Error('所属系统不能超过20个字符');
    const custom=readCustomSystems();
    if(!baseSystems.includes(name)&&!custom.includes(name)){custom.push(name);try{localStorage.setItem(systemStorageKey,JSON.stringify(custom));}catch(e){/* 本机存储不可用时仅保留本次会话值 */}}
    return name;
  }
  const models=['麒麟清扫车','爱瑞特纯电动高压冲洗车','中联清洗车','三力洒水车','泰坦智能驾驶洒水车','麒麟无人化扫地车','长城多用途货车','独角兽'];
  const projects=['鸠江项目','椒北街道','镜湖区项目','鸠江江北项目','鸠江开发区项目','嘉定研发','陵水项目'];
  const exemptStatuses=['待分配','待部署','待报废','已报废','待处置','已处置','调拨中','禁用'];
  const clone=x=>JSON.parse(JSON.stringify(x));
  // 兼容旧工具文本；斜线、空格保留在名称中，避免拆散型号或规格。
  const tagValues=value=>[...new Set((Array.isArray(value)?value:[value]).flatMap(x=>String(x??'').split(/[,，;；、\r\n]+/)).map(x=>x.trim()).filter(Boolean))];
  const uid=()=>global.crypto?.randomUUID?.()||'m-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const item=(id,system,part,name,standard,cycle)=>({id,system,part,name,standard,cycle});
  const dayItems=[item('i1','底盘系统','轮胎','检查胎压及轮胎外观','胎压符合车辆使用要求，胎面无明显损伤、异物。','day'),item('i2','边刷系统','边刷','检查边刷磨损与固定','刷毛无严重磨损，固定牢靠，旋转无异响。','day'),item('i3','水路系统','水箱与管路','检查水位及管路渗漏','水量满足作业需求，接头及管路无渗漏。','day'),item('i4','照明系统','前后灯组','检查灯光功能','照明、转向、制动灯工作正常。','day')];
  const seeds=[
    {id:'plan-day',name:'麒麟清扫车日常运维检查标准',models:['麒麟清扫车'],scope:'all',projects:[],items:dayItems,exempt:['待分配','待部署','待报废','已报废','待处置','已处置','调拨中','禁用'],noWork:true,preTrip:true,notes:'日例保按自然日生成，出车前完成检查。',createdBy:'管理员',createdAt:'2026-10-15 09:30',updatedBy:'管理员',updatedAt:'2026-10-17 09:20'},
    {id:'plan-week',name:'麒麟清扫车周期运维检查标准',models:['麒麟清扫车'],scope:'selected',projects:['鸠江项目'],items:[item('i5','底盘系统','制动装置','检查制动管路','管路完好，无松脱、渗漏。','week'),item('i6','滚刷系统','滚刷轴承','检查润滑及转动','润滑良好，转动平稳，无卡滞。','week'),item('i7','电气系统','电气线束','检查绝缘及接插件','绝缘完整、固定牢靠，接插件无松动。','quarter'),item('i8','整车','紧固件','检查整车紧固件','关键紧固件无缺失、松动，按作业指导书检查。','half-year'),item('i9','自动驾驶系统','传感器','检查传感器安装及功能','安装牢固，感知系统自检通过。','year')],exempt:['待报废','已报废','待处置','已处置','禁用'],noWork:false,preTrip:false,notes:'不同周期任务独立生成、分别完成。',createdBy:'管理员',createdAt:'2026-10-15 10:00',updatedBy:'管理员',updatedAt:'2026-10-16 14:10'},
    {id:'plan-water',name:'中联清洗车运维检查标准',models:['中联清洗车'],scope:'selected',projects:['镜湖区项目'],items:[item('i10','水路系统','高压水泵','检查水泵及密封','压力稳定，密封完好，无异常振动。','two-days'),item('i11','电气系统','电池连接','检查接线与防护','连接牢固，防护罩完好，无烧蚀。','week')],exempt:['待报废','已报废'],noWork:false,preTrip:false,notes:'',createdBy:'管理员',createdAt:'2026-10-16 11:00',updatedBy:'管理员',updatedAt:'2026-10-16 11:00'}
  ];
  // 任务保存独立检查标准与检查项快照；源检查标准增删改不会改变这些历史样例。
  // 截止时间按原型展示口径推算：日检为生成日24:00，其余周期为周期末日24:00。
  const deadlineFor=(date,cycleId)=>{
    const [y,m,d]=date.split('-').map(Number),start=new Date(Date.UTC(y,m-1,d)),end=new Date(start);
    if(cycleId==='two-days')end.setUTCDate(end.getUTCDate()+1);
    else if(['week','two-weeks','three-weeks'].includes(cycleId))end.setUTCDate(end.getUTCDate()+({week:7,'two-weeks':14,'three-weeks':21}[cycleId]-1));
    else if(['month','two-months','quarter','half-year','year'].includes(cycleId)){
      const months={month:1,'two-months':2,quarter:3,'half-year':6,year:12}[cycleId],day=start.getUTCDate();
      end.setUTCMonth(end.getUTCMonth()+months,1);
      const last=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate();
      end.setUTCDate(Math.min(day,last)-1);
    }
    return end.getUTCFullYear()+'-'+String(end.getUTCMonth()+1).padStart(2,'0')+'-'+String(end.getUTCDate()).padStart(2,'0')+' 24:00';
  };
  // 任务样例的结果字典与城市管家移动端保持一致：正常/异常/待定/待检查 + 结果来源 + 执行状态 + 异常处置 + 执行留痕。
  const EXEC_ITEM=x=>!!(x&&x.actionType&&x.actionType!=='检查');
  const STAGE_SOURCE={'vehicle-self':'vehicle','control-check':'control','manual':'manual'};
  const setNormal=(x,source)=>{x.result='正常';x.resultSource=source||STAGE_SOURCE[x.checkStage]||'manual';if(EXEC_ITEM(x))x.executionStatus='completed';x.resultNote=x.resultNote||'检查符合判定标准。';return x;};
  const setBatch=x=>{x.result='正常';x.resultSource='batch';if(EXEC_ITEM(x))x.executionStatus='completed';x.resultNote='批量确认完成，符合判定标准。';return x;};
  const setAbnormal=(x,o={})=>{x.result='异常';x.resultSource=o.source||'manual';if(EXEC_ITEM(x))x.executionStatus=o.unable?'unable':'completed';x.resultNote=o.note||'';x.mediaCount=o.media==null?1:o.media;x.reportedBy=o.by||'';x.reportedAt=o.at||'';x.reviewNote=o.reviewNote||'';x.issue=o.issue||null;x.repair=o.repair||null;return x;};
  const setUnknown=x=>{x.result='待定';x.resultSource='manual';return x;};
  const applyProfile=(items,p)=>{
    const byId=Object.fromEntries(items.map(x=>[x.id,x]));
    if(p.allNormal)items.forEach(x=>setNormal(x));
    (p.normal||[]).forEach(id=>{if(byId[id])setNormal(byId[id]);});
    (p.batch||[]).forEach(id=>{if(byId[id])setBatch(byId[id]);});
    (p.issues||[]).forEach(i=>{if(byId[i.id])setAbnormal(byId[i.id],i);});
    (p.unknown||[]).forEach(id=>{if(byId[id])setUnknown(byId[id]);});
    (p.pending||[]).forEach(id=>{const x=byId[id];if(x){x.result='待检查';x.resultSource='';x.executionStatus=EXEC_ITEM(x)?'pending':'';x.resultNote='';x.mediaCount=0;}});
    // 车端自检异常或未返回：转人工逐项确认，人工确认正常须补充复核说明。
    (p.vehicleIssues||[]).forEach(v=>{const x=byId[v.id];if(!x)return;x.vehicleIssue=v.type;if(v.source)x.resultSource=v.source;if(v.review)x.reviewNote=v.review;});
    return items;
  };
  const task=(id,plan,cycle,vehicle,date,status,cfg={})=>{
    const items=clone(plan.items.filter(x=>x.cycle===cycle));
    items.forEach(x=>{x.result='待检查';x.resultSource='';x.executionStatus=EXEC_ITEM(x)?'pending':'';x.resultNote='';x.mediaCount=0;x.reviewNote='';x.reportedBy='';x.reportedAt='';x.issue=null;x.repair=null;});
    if(cfg.profile)applyProfile(items,cfg.profile);
    return {id,planId:plan.id,planName:plan.name,model:(plan.models&&plan.models[0])||'—',cycle,...vehicle,generated:date+' 00:00',deadline:deadlineFor(date,cycle),window:cycle==='day'?date+' 00:00—24:00':'所属'+cycles.find(c=>c.id===cycle).name+'周期内',requirement:cycle==='day'&&plan.preTrip?'每日出车前完成':'在所属周期内 00:00—24:00 完成',status,startedAt:cfg.started||'',completed:cfg.completed||'',completedBy:cfg.who||'',executorRole:cfg.role||'',conclusion:cfg.conclusion||'',scan:cfg.scan||null,batches:cfg.batches||[],items};
  };
  const v1={vin:'LSVAU2A39EN000001',assetId:1,plate:'京ADG090',iotCode:'14156',project:'鸠江项目'},v2={vin:'LSVAU2A39EN000009',assetId:9,plate:'粤AEE077',iotCode:'14161',project:'鸠江项目'},v3={vin:'LSVAU2A39EN000003',assetId:3,plate:'浙JAR6538',iotCode:'14158',project:'镜湖区项目'};
  // 任务样例在清单补齐检查环节后统一装配，见本文件 X1-SW 编排信息段落。
  let tasks=[];
  // 旧版 V3.1 来源基线，仅用于识别未修改的本机检查项并安全升级。
  const legacyX1Items=[
  {
    "id": "x1-1",
    "system": "三轮线控底盘",
    "part": "轮胎-橡胶实心-400-方形-中空轮辋 V2.0",
    "name": "胎面是否磨损\n是否缠绕异物",
    "standard": "沟槽不低于1mm\n无异物缠绕",
    "cycle": "day",
    "sourceNo": 1,
    "partNumber": "G21310101A",
    "partVersion": "B",
    "disposition": "更换/清理",
    "tools": "",
    "method": "独角兽滚扫机器人V3.0服务包",
    "methodUrl": "https://zi9wcyo1i5.feishu.cn/wiki/Uwnbwf4hbip9zWkUcRTc3QSbnqe",
    "sourceNotes": "前轮",
    "sourceCycle": "日"
  },
  {
    "id": "x1-2",
    "system": "三轮线控底盘",
    "part": "轮胎-橡胶实心-400-方形-六边形轮辋 V1.0",
    "name": "胎面是否磨损\n是否缠绕异物",
    "standard": "沟槽不低于1mm\n无异物缠绕",
    "cycle": "day",
    "sourceNo": 2,
    "partNumber": "G11310102A",
    "partVersion": "B",
    "disposition": "更换/清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "后轮",
    "sourceCycle": "日"
  },
  {
    "id": "x1-3",
    "system": "三轮线控底盘",
    "part": "旋转模组-48-1500-1250-C-A-V2.0",
    "name": "驱动电机转动是否正常",
    "standard": "可正常前进后退、无异响",
    "cycle": "day",
    "sourceNo": 3,
    "partNumber": "G23379770A",
    "partVersion": "A",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "驱动电机",
    "sourceCycle": "日"
  },
  {
    "id": "x1-4",
    "system": "三轮线控底盘",
    "part": "旋转模组-48-1500-1250-C-A-V2.A",
    "name": "驱动电机转动是否正常",
    "standard": "可正常前进后退、无异响",
    "cycle": "day",
    "sourceNo": 4,
    "partNumber": "G23379771A",
    "partVersion": "A",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "驱动电机",
    "sourceCycle": "日"
  },
  {
    "id": "x1-5",
    "system": "三轮线控底盘",
    "part": "右制动钳总成",
    "name": "制动卡钳是否正常",
    "standard": "卡钳无脱落，破损，卡钳内无异物",
    "cycle": "day",
    "sourceNo": 5,
    "partNumber": "G01350100B",
    "partVersion": "B",
    "disposition": "更换/清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-6",
    "system": "三轮线控底盘",
    "part": "制动盘",
    "name": "制动盘是否异常磨损",
    "standard": "制动摩擦片厚度标准：＞2mm",
    "cycle": "day",
    "sourceNo": 6,
    "partNumber": "G21350110B",
    "partVersion": "B",
    "disposition": "更换",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-7",
    "system": "三轮线控底盘",
    "part": "X1-SW-V3.1-制动器结构装置V1.0",
    "name": "制动管路是否正常",
    "standard": "刹车油管无老化、破损漏油",
    "cycle": "day",
    "sourceNo": 7,
    "partNumber": "G21350000A",
    "partVersion": "C",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-8",
    "system": "三轮线控底盘",
    "part": "制动器-电子液压-48-8000 V2.0",
    "name": "EHB是否正常工作",
    "standard": "刹车灵敏，制动距离短正常",
    "cycle": "day",
    "sourceNo": 8,
    "partNumber": "G21357501B",
    "partVersion": "C",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-9",
    "system": "三轮线控底盘",
    "part": "智能旋转模组-12-360-600-C-B V1.0",
    "name": "转向是否工作正常\n车辆行驶无跑偏",
    "standard": "转向电机工作正常，无异响\n100m内跑偏2m以内",
    "cycle": "day",
    "sourceNo": 9,
    "partNumber": "G21340100A",
    "partVersion": "D",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-10",
    "system": "边刷系统",
    "part": "边刷-D450-0.8-GN V1.0",
    "name": "边刷是否缠绕异物\n边刷刷毛是否变形",
    "standard": "无异物缠绕\n刷毛无扭曲、翘边",
    "cycle": "day",
    "sourceNo": 10,
    "partNumber": "G321415017",
    "partVersion": "A",
    "disposition": "清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-11",
    "system": "边刷系统",
    "part": "智能旋转模组-48-100-873-C-B-V2.0",
    "name": "转动是否正常",
    "standard": "转速900r/min±20",
    "cycle": "day",
    "sourceNo": 11,
    "partNumber": "G23101100E",
    "partVersion": "C",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "扫盘电机",
    "sourceCycle": "日"
  },
  {
    "id": "x1-12",
    "system": "边刷系统",
    "part": "智能旋转模组-48-100-873-C-B-V2.0",
    "name": "转动是否正常",
    "standard": "转速900r/min±20",
    "cycle": "day",
    "sourceNo": 12,
    "partNumber": "G231011001",
    "partVersion": "A",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "扫盘电机",
    "sourceCycle": "日"
  },
  {
    "id": "x1-13",
    "system": "边刷系统",
    "part": "智能旋转模组-48-80-1000-C-B-V2.0",
    "name": "转动是否正常",
    "standard": "扫盘正常提升回收、无卡滞",
    "cycle": "day",
    "sourceNo": 13,
    "partNumber": "G22140150F",
    "partVersion": "A",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "回正电机",
    "sourceCycle": "日"
  },
  {
    "id": "x1-14",
    "system": "边刷系统",
    "part": "X1-SW-V3.1-边刷系统 V1-接地自调整结构 V1.0",
    "name": "扫盘下压、自浮是否正常",
    "standard": "扫盘转动过程中无明显跳动",
    "cycle": "day",
    "sourceNo": 14,
    "partNumber": "G221400000",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-15",
    "system": "边刷系统",
    "part": "扫盘防护总成",
    "name": "防碰撞功能是否正常",
    "standard": "按压防碰撞机构，车辆无法前进",
    "cycle": "day",
    "sourceNo": 15,
    "partNumber": "G22141200A",
    "partVersion": "C",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-16",
    "system": "滚刷系统",
    "part": "滚刷-V-D350 V1.0",
    "name": "滚刷是否缠绕异物\n滚刷接地是否正常",
    "standard": "无异物缠绕\n滚刷接地宽度70-90mm",
    "cycle": "day",
    "sourceNo": 16,
    "partNumber": "G22330600A",
    "partVersion": "C",
    "disposition": "清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-17",
    "system": "滚刷系统",
    "part": "滚刷侧边胶皮",
    "name": "侧边胶皮是否破损、扭曲\n侧边胶皮接地距离是否正常",
    "standard": "无破损、扭曲\n离地距离0-2mm（平整地面，水箱加满）",
    "cycle": "day",
    "sourceNo": 17,
    "partNumber": "G22330003A",
    "partVersion": "B",
    "disposition": "更换/调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-18",
    "system": "滚刷系统",
    "part": "电机-48-950-PMSM-H-v1.0",
    "name": "滚刷电机转动是否正常",
    "standard": "转速500r/min±20，无异响",
    "cycle": "day",
    "sourceNo": 18,
    "partNumber": "G23820001F",
    "partVersion": "A",
    "disposition": "更换/调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "滚刷电机",
    "sourceCycle": "日"
  },
  {
    "id": "x1-19",
    "system": "滚刷系统",
    "part": "鄂板胶皮",
    "name": "鄂板胶皮离地间隙是否正常",
    "standard": "离地距离10-20mm（平整地面，水箱加满）",
    "cycle": "day",
    "sourceNo": 19,
    "partNumber": "G22330401A",
    "partVersion": "B",
    "disposition": "更换/调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-20",
    "system": "滚刷系统",
    "part": "滚刷后侧胶皮",
    "name": "后侧胶皮离地间隙是否正常",
    "standard": "离地距离0-2mm（平整地面，水箱加满）",
    "cycle": "day",
    "sourceNo": 20,
    "partNumber": "G22330062A",
    "partVersion": "B",
    "disposition": "更换/调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-21",
    "system": "滚刷系统",
    "part": "智能直线模组-12-500-80-200-B v1.0",
    "name": "滚刷推杆升降功能是否正常",
    "standard": "正常升降，无卡滞",
    "cycle": "day",
    "sourceNo": 21,
    "partNumber": "G22330550A",
    "partVersion": "A",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "滚刷提升推杆",
    "sourceCycle": "日"
  },
  {
    "id": "x1-22",
    "system": "滚刷系统",
    "part": "智能直线模组-12-500-120-305-A v1.0",
    "name": "后门开闭推杆升降功能是否正常",
    "standard": "正常升降，后门闭合无松动",
    "cycle": "day",
    "sourceNo": 22,
    "partNumber": "G23990004A",
    "partVersion": "A",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-23",
    "system": "滚刷系统",
    "part": "智能直线模组-12-500-120-305-A v1.A",
    "name": "后门开闭推杆升降功能是否正常",
    "standard": "正常升降，后门闭合无松动",
    "cycle": "day",
    "sourceNo": 23,
    "partNumber": "G23990005A",
    "partVersion": "A",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-24",
    "system": "滚刷系统",
    "part": "智能直线模组-12-250-60-241.7-A v1.0",
    "name": "鄂板提升推杆功能是否正常",
    "standard": "鄂板开闭正常",
    "cycle": "day",
    "sourceNo": 24,
    "partNumber": "G23990006A",
    "partVersion": "A",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-25",
    "system": "滚刷系统",
    "part": "D型空心发泡密封条",
    "name": "后门密封条状态是否正常",
    "standard": "密封条无破损、脱落",
    "cycle": "day",
    "sourceNo": 25,
    "partNumber": "G22160231A",
    "partVersion": "B",
    "disposition": "更换/调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-26",
    "system": "滚刷系统",
    "part": "X1-SW-V3.1-滚扫系统 V1-垃圾箱结构 V1.0",
    "name": "后门密封面是否洁净\n垃圾箱内相对洁净",
    "standard": "清理垃圾箱及后门面板，确保密封条接触面整洁\n垃圾箱内部无淤泥堆积",
    "cycle": "day",
    "sourceNo": 26,
    "partNumber": "G221600000",
    "partVersion": "C",
    "disposition": "清洗",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-27",
    "system": "滚刷系统",
    "part": "电机-12-40-BDC-# v1.A",
    "name": "电机转动是否正常",
    "standard": "电机转动正常，无卡滞",
    "cycle": "day",
    "sourceNo": 27,
    "partNumber": "G23379761A",
    "partVersion": "C",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-28",
    "system": "滚刷系统",
    "part": "电机-12-40-BDC-# v1.0",
    "name": "电机转动是否正常",
    "standard": "电机转动正常，无卡滞",
    "cycle": "day",
    "sourceNo": 28,
    "partNumber": "G23379760A",
    "partVersion": "C",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-29",
    "system": "滚刷系统",
    "part": "过滤箱顶板胶条",
    "name": "密封条状态是否正常",
    "standard": "密封条无破损、脱落",
    "cycle": "day",
    "sourceNo": 29,
    "partNumber": "G22360107A",
    "partVersion": "B",
    "disposition": "更换/调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-30",
    "system": "滚刷系统",
    "part": "滤筒-褶式-D230/L300/2.65 V1.0",
    "name": "滤筒状态是否正常",
    "standard": "滤筒无破损、结块",
    "cycle": "day",
    "sourceNo": 30,
    "partNumber": "G22360126A",
    "partVersion": "B",
    "disposition": "更换",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-31",
    "system": "水路系统",
    "part": "外丝尼龙单喷",
    "name": "喷嘴喷水形状是否正常\n喷水路径是否被阻挡",
    "standard": "喷水形状为扇形\n无阻挡，可完整喷到地面",
    "cycle": "day",
    "sourceNo": 31,
    "partNumber": "G22220751A",
    "partVersion": "B",
    "disposition": "清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-32",
    "system": "水路系统",
    "part": "X1-SW-V3.1-水路系统 V1-降尘水路 V1.0",
    "name": "管路密封正常",
    "standard": "水路无漏水情况",
    "cycle": "day",
    "sourceNo": 32,
    "partNumber": "G22220700A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-33",
    "system": "水路系统",
    "part": "自清洁水壶总成",
    "name": "自清洁水箱玻璃水量是否正常",
    "standard": "满箱（以加注口处看到玻璃水为参考）",
    "cycle": "day",
    "sourceNo": 33,
    "partNumber": "G22220910A",
    "partVersion": "B",
    "disposition": "加注",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-34",
    "system": "电气系统",
    "part": "X1-SW-V3.1-电气系统 V1.0",
    "name": "整车上电是否正常",
    "standard": "车辆正常上电，屏幕画面正常，无双闪",
    "cycle": "day",
    "sourceNo": 34,
    "partNumber": "G239200000",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-35",
    "system": "电气系统",
    "part": "动力电池充放电线束",
    "name": "充电口是否洁净",
    "standard": "充电喇叭口内充电插孔位置无积灰",
    "cycle": "day",
    "sourceNo": 35,
    "partNumber": "G23401288B",
    "partVersion": "B",
    "disposition": "清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-36",
    "system": "白车身系统",
    "part": "智能旋转模组-12-30-4-R v1.A",
    "name": "开盖执行器转动是否正常",
    "standard": "加水充电口盖板正常开闭",
    "cycle": "day",
    "sourceNo": 36,
    "partNumber": "G23990051A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-37",
    "system": "白车身系统",
    "part": "智能旋转模组-12-30-4-R v1.0",
    "name": "开盖执行器转动是否正常",
    "standard": "控制开关盖板正常开闭",
    "cycle": "day",
    "sourceNo": 37,
    "partNumber": "G23990053A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-38",
    "system": "白车身系统",
    "part": "前盖锁总成",
    "name": "前盖锁功能是否正常",
    "standard": "可正常上锁",
    "cycle": "day",
    "sourceNo": 38,
    "partNumber": "G23379743A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-39",
    "system": "白车身系统",
    "part": "滚刷左门锁总成",
    "name": "滚刷左门锁功能是否正常",
    "standard": "可正常上锁",
    "cycle": "day",
    "sourceNo": 39,
    "partNumber": "G23379733A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-40",
    "system": "白车身系统",
    "part": "电池舱门锁总成",
    "name": "电池舱门锁功能是否正常",
    "standard": "可正常上锁",
    "cycle": "day",
    "sourceNo": 40,
    "partNumber": "G23379742A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-41",
    "system": "白车身系统",
    "part": "后盖锁总成",
    "name": "后盖锁功能是否正常",
    "standard": "可正常上锁",
    "cycle": "day",
    "sourceNo": 41,
    "partNumber": "G23379738A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-42",
    "system": "白车身系统",
    "part": "X1-SW-V3.1-白车身系统 V1-外覆盖件 V1.0",
    "name": "覆盖件外观是否正常",
    "standard": " 凹坑与变形直径≤50mm，无破损",
    "cycle": "day",
    "sourceNo": 42,
    "partNumber": "G223200000",
    "partVersion": "A",
    "disposition": "更换",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-43",
    "system": "照明系统",
    "part": "X1-SW-V3.1-照明系统-V1.0",
    "name": "前日间行车灯，前组合大灯，补光灯和后贯穿式尾灯等功能正常，且灯内无水雾",
    "standard": "工作正常，灯内无水雾",
    "cycle": "day",
    "sourceNo": 43,
    "partNumber": "G239300000",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-44",
    "system": "自动驾驶系统",
    "part": "X1-SW-V3.1-自动驾驶系统 V1-液冷装置-1.8-35 V1.0",
    "name": "冷却管路状态是否正常",
    "standard": "无油液泄漏",
    "cycle": "day",
    "sourceNo": 44,
    "partNumber": "G24170000A",
    "partVersion": "A",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-45",
    "system": "自动驾驶系统",
    "part": "相机- 环视 V1.0",
    "name": "表面是否洁净",
    "standard": "表面无灰尘、水分、手印等",
    "cycle": "day",
    "sourceNo": 45,
    "partNumber": "9E4120206F",
    "partVersion": "B",
    "disposition": "清洗",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-46",
    "system": "自动驾驶系统",
    "part": "冷排风扇",
    "name": "冷排风扇是否工作正常、表面无异物",
    "standard": "散热风扇正常运转，散热格栅表面无灰尘、毛絮堆积",
    "cycle": "day",
    "sourceNo": 46,
    "partNumber": "9E4170201Q",
    "partVersion": "B",
    "disposition": "清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-47",
    "system": "自动驾驶系统",
    "part": "相机-周视 v1.0",
    "name": "表面是否洁净",
    "standard": "表面无灰尘、水分、手印等",
    "cycle": "day",
    "sourceNo": 47,
    "partNumber": "9E4120201B",
    "partVersion": "B",
    "disposition": "清洗",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-48",
    "system": "自动驾驶系统",
    "part": "96线补盲雷达",
    "name": "表面是否洁净",
    "standard": "表面无灰尘、水分、手印等",
    "cycle": "day",
    "sourceNo": 48,
    "partNumber": "9F4120103A",
    "partVersion": "A",
    "disposition": "清洗",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-49",
    "system": "自动驾驶系统",
    "part": "相机- 红绿灯 v1.0",
    "name": "表面是否洁净",
    "standard": "表面无灰尘、水分、手印等",
    "cycle": "day",
    "sourceNo": 49,
    "partNumber": "9E4120203D",
    "partVersion": "A",
    "disposition": "清洗",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-50",
    "system": "整车",
    "part": "X1-SW-V3.1",
    "name": "外观面、前后仓体是否洁净",
    "standard": "外观面、前后仓体无灰尘堆积",
    "cycle": "day",
    "sourceNo": 50,
    "partNumber": "G200000000",
    "partVersion": "A",
    "disposition": "清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "日"
  },
  {
    "id": "x1-51",
    "system": "水路系统",
    "part": "水过滤器",
    "name": "滤网状态是否正常",
    "standard": "滤网无异物附着",
    "cycle": "two-days",
    "sourceNo": 51,
    "partNumber": "G22220702A",
    "partVersion": "B",
    "disposition": "清洗",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "两日"
  },
  {
    "id": "x1-52",
    "system": "三轮线控底盘",
    "part": "X1-SW-V3.1-三轮线控底盘V1_底盘前轮结构装置 V1.0",
    "name": "左右两侧的前轮螺母有无松动",
    "standard": "左右两个前轮螺母紧固，无松动，紧固扭矩280~300N.m",
    "cycle": "week",
    "sourceNo": 52,
    "partNumber": "G21310200A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "周"
  },
  {
    "id": "x1-53",
    "system": "三轮线控底盘",
    "part": "右前制动器转接支架焊合",
    "name": "右前制动器转接支架焊合紧固螺栓有无松动",
    "standard": "螺栓无松动，紧固扭矩80N.m±5",
    "cycle": "week",
    "sourceNo": 53,
    "partNumber": "G21350170A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "周"
  },
  {
    "id": "x1-54",
    "system": "三轮线控底盘",
    "part": "减振器-液压-L457-C34 V1.0",
    "name": "前减振器状态是否正常",
    "standard": "无漏油、破损开裂\n减振高度一致，车身高度左右误差小于2mm",
    "cycle": "week",
    "sourceNo": 54,
    "partNumber": "G11290501A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "周"
  },
  {
    "id": "x1-55",
    "system": "三轮线控底盘",
    "part": "减振器-液压-L340-C21.5 V1.0",
    "name": "后减振器状态是否正常",
    "standard": "无漏油、破损开裂\n减振高度一致，车身高度左右误差小于2mm",
    "cycle": "week",
    "sourceNo": 55,
    "partNumber": "G21291500A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "周"
  },
  {
    "id": "x1-56",
    "system": "边刷系统",
    "part": "边刷-D450-0.8-GN V1.0",
    "name": "边刷刷毛长度符合清扫要求",
    "standard": "边刷刷毛长度不小于130mm",
    "cycle": "week",
    "sourceNo": 56,
    "partNumber": "G321415017",
    "partVersion": "A",
    "disposition": "更换",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "周"
  },
  {
    "id": "x1-57",
    "system": "滚刷系统",
    "part": "滚刷-V-D350 V1.0",
    "name": "滚刷刷毛长度符合清扫要求",
    "standard": "滚刷刷毛长度不小于90mm，偏磨差值不大于3mm",
    "cycle": "week",
    "sourceNo": 57,
    "partNumber": "G22330600A",
    "partVersion": "C",
    "disposition": "更换",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "周"
  },
  {
    "id": "x1-58",
    "system": "滚刷系统",
    "part": "滚刷骨架焊合",
    "name": "滚刷骨架内壁是否洁净",
    "standard": "滚刷骨架内壁无淤泥堆积",
    "cycle": "week",
    "sourceNo": 58,
    "partNumber": "G22330100A",
    "partVersion": "C",
    "disposition": "清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "周"
  },
  {
    "id": "x1-59",
    "system": "滚刷系统",
    "part": "前过滤箱",
    "name": "前过滤箱内壁是否洁净",
    "standard": "前过滤箱内壁无灰尘堆积",
    "cycle": "week",
    "sourceNo": 59,
    "partNumber": "G22360101B",
    "partVersion": "B",
    "disposition": "清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "周"
  },
  {
    "id": "x1-60",
    "system": "滚刷系统",
    "part": "鄂板总成",
    "name": "鄂板机构运动是否正常",
    "standard": "运动顺畅，无卡滞，无淤泥堆积",
    "cycle": "week",
    "sourceNo": 60,
    "partNumber": "G22330400A",
    "partVersion": "B",
    "disposition": "清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "周"
  },
  {
    "id": "x1-61",
    "system": "水路系统",
    "part": "自清洁水壶总成",
    "name": "自清洁水箱玻璃水量是否正常",
    "standard": "满箱（以加注口处看到玻璃水为参考）",
    "cycle": "week",
    "sourceNo": 61,
    "partNumber": "G22220910A",
    "partVersion": "B",
    "disposition": "加注",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "周"
  },
  {
    "id": "x1-62",
    "system": "滚刷系统",
    "part": "滤筒-褶式-D230/L300/2.65 V1.0",
    "name": "滤筒表面积灰/破损是否严重",
    "standard": "滤筒褶皱内无大量灰尘结块、无破损",
    "cycle": "quarter",
    "sourceNo": 62,
    "partNumber": "G22360126A",
    "partVersion": "B",
    "disposition": "更换/清理",
    "tools": "滤筒灰尘回收专用装置",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-63",
    "system": "滚刷系统",
    "part": "垃圾箱前安装支架",
    "name": "垃圾箱紧固螺栓是否松动",
    "standard": "紧固扭矩6N.m±1",
    "cycle": "quarter",
    "sourceNo": 63,
    "partNumber": "G22160001A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-64",
    "system": "滚刷系统",
    "part": "垃圾箱后安装支架",
    "name": "垃圾箱紧固螺栓是否松动",
    "standard": "紧固扭矩6N.m±1",
    "cycle": "quarter",
    "sourceNo": 64,
    "partNumber": "G22160002A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-65",
    "system": "滚刷系统",
    "part": "滚刷左安装支架焊合",
    "name": "滚刷骨架紧固螺栓/螺母是否松动",
    "standard": "M10：45N.m±5；M6：10N.m±1",
    "cycle": "quarter",
    "sourceNo": 65,
    "partNumber": "G22330130A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-66",
    "system": "滚刷系统",
    "part": "滚刷右安装支架焊合",
    "name": "滚刷骨架紧固螺栓/螺母是否松动",
    "standard": "M10：45N.m±5；M6：10N.m±1",
    "cycle": "quarter",
    "sourceNo": 66,
    "partNumber": "G22330140A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-67",
    "system": "滚刷系统",
    "part": "过滤连杆铰链R",
    "name": "铰链紧固螺栓是否松动",
    "standard": "紧固扭矩6N.m±1",
    "cycle": "quarter",
    "sourceNo": 67,
    "partNumber": "G22360137A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-68",
    "system": "滚刷系统",
    "part": "过滤连杆铰链L",
    "name": "铰链紧固螺栓是否松动",
    "standard": "紧固扭矩6N.m±1",
    "cycle": "quarter",
    "sourceNo": 68,
    "partNumber": "G223601030",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-69",
    "system": "三轮线控底盘",
    "part": "左下摆臂焊合",
    "name": "摆臂焊合紧固螺母是否松动",
    "standard": "M20：130N.m±5，M12：80N.m±5",
    "cycle": "quarter",
    "sourceNo": 69,
    "partNumber": "G21291101A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-70",
    "system": "三轮线控底盘",
    "part": "右下摆臂焊合",
    "name": "摆臂焊合紧固螺母是否松动",
    "standard": "M20：130N.m±5，M12：80N.m±5",
    "cycle": "quarter",
    "sourceNo": 70,
    "partNumber": "G21291114A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-71",
    "system": "三轮线控底盘",
    "part": "制动器-电子液压-48-8000 V2.0",
    "name": "EHB制动压力是否正常",
    "standard": "制动压力10Mpa",
    "cycle": "quarter",
    "sourceNo": 71,
    "partNumber": "G21357501B",
    "partVersion": "C",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-72",
    "system": "三轮线控底盘",
    "part": "轮胎-橡胶实心-400-方形-六边形轮辋 V1.0",
    "name": "轮胎固定螺栓是否松动",
    "standard": "紧固扭矩35N.m±3",
    "cycle": "quarter",
    "sourceNo": 72,
    "partNumber": "G11310102A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "后轮",
    "sourceCycle": "季"
  },
  {
    "id": "x1-73",
    "system": "三轮线控底盘",
    "part": "M6搭铁螺钉",
    "name": "搭铁螺母是否松动",
    "standard": "紧固扭矩6-8N.m",
    "cycle": "quarter",
    "sourceNo": 73,
    "partNumber": "TLFL020211A",
    "partVersion": "/",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-74",
    "system": "三轮线控底盘",
    "part": "扫盘支架焊合",
    "name": "扫盘支架焊合紧固螺栓是否松动",
    "standard": "紧固扭矩25N.m±3",
    "cycle": "quarter",
    "sourceNo": 74,
    "partNumber": "G21261278B",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-75",
    "system": "电气系统",
    "part": "蓄电池-LFP-12.8-30 v1.0",
    "name": "蓄电池工作是否正常",
    "standard": "电压不低于12V",
    "cycle": "quarter",
    "sourceNo": 75,
    "partNumber": "G03370301A",
    "partVersion": "C",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-76",
    "system": "电气系统",
    "part": "X1-SW-V3.1-电气系统 V1.0",
    "name": "CAN电压是否正常",
    "standard": "3.5>CAN_H电压>2.5\n2.5>CAN_L电压>1.5",
    "cycle": "quarter",
    "sourceNo": 76,
    "partNumber": "G239200000",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-77",
    "system": "侧抽式换电系统",
    "part": "动力电池-LFP-51.2-210 v2.1",
    "name": "动力电池工作是否正常\n进行充放电维护",
    "standard": "电压不低于49.6V",
    "cycle": "quarter",
    "sourceNo": 77,
    "partNumber": "G232101000",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-78",
    "system": "侧抽式换电系统",
    "part": "X1-SW-V3.1-侧抽式换电系统 V1.0",
    "name": "动力带电池紧固螺栓无松动",
    "standard": "紧固扭矩25N.m±3",
    "cycle": "quarter",
    "sourceNo": 78,
    "partNumber": "G239100000",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-79",
    "system": "边刷系统",
    "part": "左扫盘电机支架",
    "name": "左扫盘电机支架紧固螺栓是否松动",
    "standard": "紧固扭矩25N.m±3",
    "cycle": "quarter",
    "sourceNo": 79,
    "partNumber": "G22141506A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-80",
    "system": "边刷系统",
    "part": "X1-SW-V3.1-边刷系统 V1-接地自调整结构 V1.0",
    "name": "扭簧与回正电机内部清理",
    "standard": "",
    "cycle": "quarter",
    "sourceNo": 80,
    "partNumber": "G221400000",
    "partVersion": "B",
    "disposition": "清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-81",
    "system": "白车身系统",
    "part": "LH-79-114-97-00-R-V1.0",
    "name": "连杆铰链固定螺栓是否松动",
    "standard": "紧固扭矩6N.m±1",
    "cycle": "quarter",
    "sourceNo": 81,
    "partNumber": "G22320431A",
    "partVersion": "C",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-82",
    "system": "白车身系统",
    "part": "隔断过滤器",
    "name": "隔断过滤器状态是否正常",
    "standard": "褶皱内无大量灰尘结块、无破损",
    "cycle": "quarter",
    "sourceNo": 82,
    "partNumber": "G22320475A",
    "partVersion": "B",
    "disposition": "清理",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-83",
    "system": "自动驾驶系统",
    "part": "X1-SW-V3.1-自动驾驶系统 V1.0",
    "name": "雷达、相机紧固螺栓是否松动",
    "standard": "紧固扭矩1.3N.m±0.1",
    "cycle": "quarter",
    "sourceNo": 83,
    "partNumber": "G245200000",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-84",
    "system": "自动驾驶系统",
    "part": "X1-SW-V3.1-自动驾驶系统 V1.0",
    "name": "雷达、相机标定",
    "standard": "",
    "cycle": "quarter",
    "sourceNo": 84,
    "partNumber": "G245200000",
    "partVersion": "B",
    "disposition": "标定",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "季"
  },
  {
    "id": "x1-85",
    "system": "边刷系统",
    "part": "车架连接支架焊合",
    "name": "扫盘机构紧固螺栓是否松动",
    "standard": "紧固扭矩10N.m±1",
    "cycle": "half-year",
    "sourceNo": 85,
    "partNumber": "G22141100A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "半年"
  },
  {
    "id": "x1-86",
    "system": "边刷系统",
    "part": "工程塑料法兰轴套",
    "name": "轴套磨损是否正常",
    "standard": "连杆浮动正常，无松垮",
    "cycle": "half-year",
    "sourceNo": 86,
    "partNumber": "TLFL070208A",
    "partVersion": "/",
    "disposition": "更换",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "半年"
  },
  {
    "id": "x1-87",
    "system": "边刷系统",
    "part": "上轴套",
    "name": "轴套磨损是否正常",
    "standard": "扫盘转动顺畅、无卡滞",
    "cycle": "half-year",
    "sourceNo": 87,
    "partNumber": "G22141513A",
    "partVersion": "B",
    "disposition": "更换",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "半年"
  },
  {
    "id": "x1-88",
    "system": "边刷系统",
    "part": "下轴套",
    "name": "轴套磨损是否正常",
    "standard": "扫盘转动顺畅、无卡滞",
    "cycle": "half-year",
    "sourceNo": 88,
    "partNumber": "G22141514A",
    "partVersion": "B",
    "disposition": "更换",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "半年"
  },
  {
    "id": "x1-89",
    "system": "滚刷系统",
    "part": "蜗壳盖板焊合",
    "name": "蜗壳盖板焊合紧固螺栓是否松动",
    "standard": "紧固扭矩6N.m±1",
    "cycle": "half-year",
    "sourceNo": 89,
    "partNumber": "G22180020B",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "半年"
  },
  {
    "id": "x1-90",
    "system": "滚刷系统",
    "part": "塑料轴承",
    "name": "轴套磨损是否正常",
    "standard": "后门锁钩运行正常，无松垮",
    "cycle": "half-year",
    "sourceNo": 90,
    "partNumber": "G22160003A",
    "partVersion": "B",
    "disposition": "更换",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "半年"
  },
  {
    "id": "x1-91",
    "system": "电气系统",
    "part": "X1-SW-V3.1-电气系统 V1-高低压线束 V1.0",
    "name": "线束接插件、线束连接点是否正常",
    "standard": "无松动",
    "cycle": "half-year",
    "sourceNo": 91,
    "partNumber": "G23400200A",
    "partVersion": "B",
    "disposition": "调整",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "半年"
  },
  {
    "id": "x1-92",
    "system": "三轮线控底盘",
    "part": "制动液",
    "name": "",
    "standard": "",
    "cycle": "year",
    "sourceNo": 92,
    "partNumber": "FQ8620001",
    "partVersion": "A",
    "disposition": "更换",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "年"
  },
  {
    "id": "x1-93",
    "system": "自动驾驶系统",
    "part": "X1-SW-V3.1-自动驾驶系统 V1.0",
    "name": "整机雷达、相机联合标定",
    "standard": "",
    "cycle": "year",
    "sourceNo": 93,
    "partNumber": "G245200000",
    "partVersion": "B",
    "disposition": "标定",
    "tools": "",
    "method": "",
    "methodUrl": "",
    "sourceNotes": "",
    "sourceCycle": "年"
  }
];
  // 2026-10-22 Sheet1：按原表逐行保留八项业务字段及来源附属资料。
  const x1Items=[
    {"id":"x1-1","system":"三轮线控底盘","part":"轮胎-橡胶实心-400-方形-中空轮辋 V2.0","name":"胎面是否磨损","cycle":"day","standard":"沟槽不低于1mm","actionType":"检查","method":"卷尺测量沟槽深度","tools":"卷尺","sourceNo":1,"partNumber":"G21310101A","partVersion":"B","judge":"运维员","disposition":"更换","methodUrl":"","sourceNotes":"前轮","sourceCycle":"日"},
    {"id":"x1-2","system":"三轮线控底盘","part":"轮胎-橡胶实心-400-方形-中空轮辋 V2.0","name":"清理缠绕异物","cycle":"day","standard":"无异物缠绕","actionType":"清理","method":"手动清理","tools":"","sourceNo":2,"partNumber":"G21310101A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-3","system":"三轮线控底盘","part":"轮胎-橡胶实心-400-方形-六边形轮辋 V1.0","name":"胎面是否磨损","cycle":"day","standard":"沟槽不低于1mm","actionType":"检查","method":"卷尺测量沟槽深度","tools":"卷尺","sourceNo":3,"partNumber":"G11310102A","partVersion":"B","judge":"运维员","disposition":"更换","methodUrl":"","sourceNotes":"后轮","sourceCycle":"日"},
    {"id":"x1-4","system":"三轮线控底盘","part":"轮胎-橡胶实心-400-方形-六边形轮辋 V1.0","name":"是否缠绕异物","cycle":"day","standard":"无异物缠绕","actionType":"清理","method":"手动清理","tools":"","sourceNo":4,"partNumber":"G11310102A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-5","system":"三轮线控底盘","part":"旋转模组-48-1500-1250-C-A-V2.0","name":"驱动电机转动是否正常","cycle":"day","standard":"可正常前进后退、无异响","actionType":"检查","method":"车辆已3km/h行驶100m无异常","tools":"调试屏","sourceNo":5,"partNumber":"G23379770A","partVersion":"A","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"驱动电机","sourceCycle":"日"},
    {"id":"x1-6","system":"三轮线控底盘","part":"旋转模组-48-1500-1250-C-A-V2.A","name":"驱动电机转动是否正常","cycle":"day","standard":"可正常前进后退、无异响","actionType":"检查","method":"车辆已3km/h行驶100m无异常","tools":"调试屏","sourceNo":6,"partNumber":"G23379771A","partVersion":"A","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"驱动电机","sourceCycle":"日"},
    {"id":"x1-7","system":"三轮线控底盘","part":"右制动钳总成","name":"制动卡钳是否正常","cycle":"day","standard":"卡钳无脱落，破损","actionType":"检查","method":"目视","tools":"","sourceNo":7,"partNumber":"G01350100B","partVersion":"B","judge":"运维员","disposition":"更换/调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-8","system":"三轮线控底盘","part":"制动盘","name":"制动盘是否异常磨损","cycle":"day","standard":"制动摩擦片厚度标准：＞2mm","actionType":"检查","method":"卷尺测量制动盘厚度","tools":"卷尺","sourceNo":8,"partNumber":"G21350110B","partVersion":"B","judge":"运维员","disposition":"更换","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-9","system":"三轮线控底盘","part":"X1-SW-V3.1-制动器结构装置V1.0","name":"制动管路是否正常","cycle":"day","standard":"刹车油管无老化、破损漏油","actionType":"检查","method":"目视","tools":"","sourceNo":9,"partNumber":"G21350000A","partVersion":"C","judge":"运维员","disposition":"更换/调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-10","system":"三轮线控底盘","part":"制动器-电子液压-48-8000 V2.0","name":"EHB是否正常工作","cycle":"day","standard":"刹车灵敏，制动距离短正常","actionType":"检查","method":"车辆已3km/h行驶，刹车灵敏无异常","tools":"调试屏","sourceNo":10,"partNumber":"G21357501B","partVersion":"C","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-11","system":"三轮线控底盘","part":"智能旋转模组-12-360-600-C-B V1.0","name":"转向是否工作正常\n车辆行驶无跑偏","cycle":"day","standard":"转向电机工作正常，无异响\n100m内跑偏2m以内","actionType":"检查","method":"车辆已1km/h行驶200m，无明显跑偏","tools":"调试屏","sourceNo":11,"partNumber":"G21340100A","partVersion":"D","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-12","system":"边刷系统","part":"边刷-D450-0.8-GN V1.0","name":"边刷刷毛是否变形","cycle":"day","standard":"刷毛无扭曲、翘边","actionType":"检查","method":"目视","tools":"","sourceNo":12,"partNumber":"G321415017","partVersion":"A","judge":"运维员","disposition":"更换","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-13","system":"边刷系统","part":"边刷-D450-0.8-GN V1.0","name":"清理边刷缠绕异物","cycle":"day","standard":"无异物缠绕","actionType":"清理","method":"手动清理","tools":"","sourceNo":13,"partNumber":"G321415017","partVersion":"A","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-14","system":"边刷系统","part":"智能旋转模组-48-100-873-C-B-V2.0","name":"转动是否正常","cycle":"day","standard":"转速900r/min±20","actionType":"检查","method":"启动扫盘电机，转速正常","tools":"调试屏","sourceNo":14,"partNumber":"G23101100E","partVersion":"C","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"扫盘电机","sourceCycle":"日"},
    {"id":"x1-15","system":"边刷系统","part":"智能旋转模组-48-100-873-C-B-V2.0","name":"转动是否正常","cycle":"day","standard":"转速900r/min±20","actionType":"检查","method":"启动扫盘电机，转速正常","tools":"调试屏","sourceNo":15,"partNumber":"G231011001","partVersion":"A","judge":"","disposition":"调整","methodUrl":"","sourceNotes":"扫盘电机","sourceCycle":"日"},
    {"id":"x1-16","system":"边刷系统","part":"智能旋转模组-48-80-1000-C-B-V2.0","name":"转动是否正常","cycle":"day","standard":"扫盘正常提升回收、无卡滞","actionType":"检查","method":"启动回正电机，动作正常","tools":"调试屏","sourceNo":16,"partNumber":"G22140150F","partVersion":"A","judge":"","disposition":"调整","methodUrl":"","sourceNotes":"回正电机","sourceCycle":"日"},
    {"id":"x1-17","system":"边刷系统","part":"X1-SW-V3.1-边刷系统 V1-接地自调整结构 V1.0","name":"扫盘下压、自浮是否正常","cycle":"day","standard":"扫盘转动过程中无明显跳动","actionType":"检查","method":"车辆已3km/h作业，扫盘无明显跳动","tools":"调试屏","sourceNo":17,"partNumber":"G221400000","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-18","system":"边刷系统","part":"扫盘防护总成","name":"防碰撞功能是否正常","cycle":"day","standard":"按压防碰撞机构，车辆无法前进","actionType":"检查","method":"人为主动碰撞，车辆报防碰撞","tools":"","sourceNo":18,"partNumber":"G22141200A","partVersion":"C","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-19","system":"滚刷系统","part":"滚刷-V-D350 V1.0","name":"清理滚刷异物","cycle":"day","standard":"无异物缠绕","actionType":"清理","method":"手动清理","tools":"专用勾子","sourceNo":19,"partNumber":"G22330600A","partVersion":"C","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-20","system":"滚刷系统","part":"滚刷侧边胶皮","name":"侧边胶皮是否破损、扭曲","cycle":"day","standard":"无破损、扭曲","actionType":"检查","method":"目视","tools":"","sourceNo":20,"partNumber":"G22330003A","partVersion":"B","judge":"运维员","disposition":"更换","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-21","system":"滚刷系统","part":"滚刷侧边胶皮","name":"侧边胶皮接地距离是否正常","cycle":"day","standard":"离地距离0-2mm（平整地面，水箱加满）","actionType":"检查","method":"卷尺测量胶皮离地高度","tools":"卷尺","sourceNo":21,"partNumber":"G22330003A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-22","system":"滚刷系统","part":"电机-48-950-PMSM-H-v1.0","name":"滚刷电机转动是否正常","cycle":"day","standard":"转速500r/min±20，无异响","actionType":"检查","method":"启动滚扫电机，转速正常","tools":"调试屏","sourceNo":22,"partNumber":"G23820001F","partVersion":"A","judge":"运维员","disposition":"更换/调整","methodUrl":"","sourceNotes":"滚刷电机","sourceCycle":"日"},
    {"id":"x1-23","system":"滚刷系统","part":"鄂板胶皮","name":"鄂板胶皮离地间隙是否正常","cycle":"day","standard":"离地距离10-20mm（平整地面，水箱加满）","actionType":"检查","method":"卷尺测量胶皮离地高度","tools":"卷尺","sourceNo":23,"partNumber":"G22330401A","partVersion":"B","judge":"运维员","disposition":"更换/调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-24","system":"滚刷系统","part":"滚刷后侧胶皮","name":"后侧胶皮离地间隙是否正常","cycle":"day","standard":"离地距离0-2mm（平整地面，水箱加满）","actionType":"检查","method":"卷尺测量胶皮离地高度","tools":"卷尺","sourceNo":24,"partNumber":"G22330062A","partVersion":"B","judge":"运维员","disposition":"更换/调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-25","system":"滚刷系统","part":"滚刷后侧胶皮","name":"更换后侧胶皮","cycle":"day","standard":"","actionType":"更换","method":"","tools":"","sourceNo":25,"partNumber":"G22330062A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-26","system":"滚刷系统","part":"智能直线模组-12-500-80-200-B v1.0","name":"滚刷推杆升降功能是否正常","cycle":"day","standard":"正常升降，无卡滞","actionType":"检查","method":"启动滚刷推杆，升降正常","tools":"调试屏","sourceNo":26,"partNumber":"G22330550A","partVersion":"A","judge":"运维员","disposition":"更换/调整","methodUrl":"","sourceNotes":"滚刷提升推杆","sourceCycle":"日"},
    {"id":"x1-27","system":"滚刷系统","part":"智能直线模组-12-500-120-305-A v1.0","name":"后门开闭推杆升降功能是否正常","cycle":"day","standard":"正常升降，后门闭合无松动","actionType":"检查","method":"启动后门推杆，升降正常","tools":"调试屏","sourceNo":27,"partNumber":"G23990004A","partVersion":"A","judge":"运维员","disposition":"更换/调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-28","system":"滚刷系统","part":"智能直线模组-12-500-120-305-A v1.A","name":"后门开闭推杆升降功能是否正常","cycle":"day","standard":"正常升降，后门闭合无松动","actionType":"检查","method":"启动后门推杆，升降正常","tools":"调试屏","sourceNo":28,"partNumber":"G23990005A","partVersion":"A","judge":"运维员","disposition":"更换/调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-29","system":"滚刷系统","part":"智能直线模组-12-250-60-241.7-A v1.0","name":"鄂板提升推杆功能是否正常","cycle":"day","standard":"鄂板开闭正常","actionType":"检查","method":"启动鄂板推杆，升降正常","tools":"调试屏","sourceNo":29,"partNumber":"G23990006A","partVersion":"A","judge":"运维员","disposition":"更换/调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-30","system":"滚刷系统","part":"D型空心发泡密封条","name":"后门密封条状态是否正常","cycle":"day","standard":"密封条无破损、脱落","actionType":"检查","method":"目视","tools":"","sourceNo":30,"partNumber":"G22160231A","partVersion":"B","judge":"运维员","disposition":"更换/调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-31","system":"滚刷系统","part":"X1-SW-V3.1-滚扫系统 V1-垃圾箱结构 V1.0","name":"清洗垃圾箱","cycle":"day","standard":"清理垃圾箱及后门面板，确保密封条接触面整洁\n垃圾箱内部无淤泥堆积","actionType":"清洗","method":"水枪清洗","tools":"高压水枪","sourceNo":31,"partNumber":"G221600000","partVersion":"C","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-32","system":"滚刷系统","part":"电机-12-40-BDC-# v1.A","name":"电机转动是否正常","cycle":"day","standard":"电机转动正常，无卡滞","actionType":"检查","method":"启动振尘电机，转动正常","tools":"调试屏","sourceNo":32,"partNumber":"G23379761A","partVersion":"C","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-33","system":"滚刷系统","part":"电机-12-40-BDC-# v1.0","name":"电机转动是否正常","cycle":"day","standard":"电机转动正常，无卡滞","actionType":"检查","method":"启动振尘电机，转动正常","tools":"调试屏","sourceNo":33,"partNumber":"G23379760A","partVersion":"C","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-34","system":"滚刷系统","part":"过滤箱顶板胶条","name":"密封条状态是否正常","cycle":"day","standard":"密封条无破损、脱落","actionType":"检查","method":"目视","tools":"","sourceNo":34,"partNumber":"G22360107A","partVersion":"B","judge":"运维员","disposition":"更换/调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-35","system":"滚刷系统","part":"滤筒-褶式-D230/L300/2.65 V1.0","name":"滤筒状态是否正常","cycle":"day","standard":"滤筒无破损、结块","actionType":"检查","method":"目视","tools":"","sourceNo":35,"partNumber":"G22360126A","partVersion":"B","judge":"运维员","disposition":"更换","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-36","system":"水路系统","part":"外丝尼龙单喷","name":"喷嘴喷水形状是否正常\n喷水路径是否被阻挡","cycle":"day","standard":"喷水形状为扇形\n无阻挡，可完整喷到地面","actionType":"检查","method":"目视","tools":"","sourceNo":36,"partNumber":"G22220751A","partVersion":"B","judge":"运维员","disposition":"清理","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-37","system":"水路系统","part":"X1-SW-V3.1-水路系统 V1-降尘水路 V1.0","name":"管路密封正常","cycle":"day","standard":"水路无漏水情况","actionType":"检查","method":"目视","tools":"","sourceNo":37,"partNumber":"G22220700A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-38","system":"水路系统","part":"自清洁水壶总成","name":"自清洁水箱玻璃水量是否正常","cycle":"day","standard":"满箱（以加注口处看到玻璃水为参考）","actionType":"检查","method":"目视","tools":"","sourceNo":38,"partNumber":"G22220910A","partVersion":"B","judge":"运维员","disposition":"加注","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-39","system":"电气系统","part":"X1-SW-V3.1-电气系统 V1.0","name":"整车上电是否正常","cycle":"day","standard":"车辆正常上电，屏幕画面正常，无双闪","actionType":"检查","method":"目视","tools":"","sourceNo":39,"partNumber":"G239200000","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-40","system":"电气系统","part":"动力电池充放电线束","name":"清理充电口灰尘","cycle":"day","standard":"充电喇叭口内充电插孔位置无积灰","actionType":"清理","method":"使用吹风机进行清理","tools":"吹风机","sourceNo":40,"partNumber":"G23401288B","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-41","system":"白车身系统","part":"智能旋转模组-12-30-4-R v1.A","name":"开盖执行器转动是否正常","cycle":"day","standard":"加水充电口盖板正常开闭","actionType":"检查","method":"启动执行器，动作正常","tools":"调试屏","sourceNo":41,"partNumber":"G23990051A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-42","system":"白车身系统","part":"智能旋转模组-12-30-4-R v1.0","name":"开盖执行器转动是否正常","cycle":"day","standard":"控制开关盖板正常开闭","actionType":"检查","method":"启动执行器，动作正常","tools":"调试屏","sourceNo":42,"partNumber":"G23990053A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-43","system":"白车身系统","part":"前盖锁总成","name":"前盖锁功能是否正常","cycle":"day","standard":"可正常上锁","actionType":"检查","method":"手动开关门锁","tools":"","sourceNo":43,"partNumber":"G23379743A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-44","system":"白车身系统","part":"滚刷左门锁总成","name":"滚刷左门锁功能是否正常","cycle":"day","standard":"可正常上锁","actionType":"检查","method":"手动开关门锁","tools":"","sourceNo":44,"partNumber":"G23379733A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-45","system":"白车身系统","part":"电池舱门锁总成","name":"电池舱门锁功能是否正常","cycle":"day","standard":"可正常上锁","actionType":"检查","method":"手动开关门锁","tools":"","sourceNo":45,"partNumber":"G23379742A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-46","system":"白车身系统","part":"后盖锁总成","name":"后盖锁功能是否正常","cycle":"day","standard":"可正常上锁","actionType":"检查","method":"手动开关门锁","tools":"","sourceNo":46,"partNumber":"G23379738A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-47","system":"白车身系统","part":"X1-SW-V3.1-白车身系统 V1-外覆盖件 V1.0","name":"覆盖件外观是否正常","cycle":"day","standard":"凹坑与变形直径≤50mm，无破损","actionType":"检查","method":"卷尺测量","tools":"卷尺","sourceNo":47,"partNumber":"G223200000","partVersion":"A","judge":"运维员","disposition":"更换","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-48","system":"照明系统","part":"X1-SW-V3.1-照明系统-V1.0","name":"前日间行车灯，前组合大灯，补光灯和后贯穿式尾灯等功能正常，且灯内无水雾","cycle":"day","standard":"工作正常，灯内无水雾","actionType":"检查","method":"目视","tools":"","sourceNo":48,"partNumber":"G239300000","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-49","system":"自动驾驶系统","part":"X1-SW-V3.1-自动驾驶系统 V1-液冷装置-1.8-35 V1.0","name":"冷却管路状态是否正常","cycle":"day","standard":"无油液泄漏","actionType":"检查","method":"目视","tools":"","sourceNo":49,"partNumber":"G24170000A","partVersion":"A","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-50","system":"自动驾驶系统","part":"相机- 环视 V1.0","name":"清洗相机","cycle":"day","standard":"表面无灰尘、水分、手印等","actionType":"清洗","method":"手动擦拭","tools":"抹布","sourceNo":50,"partNumber":"9E4120206F","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-51","system":"自动驾驶系统","part":"冷排风扇","name":"清理冷排风扇异物","cycle":"day","standard":"散热风扇正常运转，散热格栅表面无灰尘、毛絮堆积","actionType":"清理","method":"采用吹风机清理异物","tools":"吹风机","sourceNo":51,"partNumber":"9E4170201Q","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-52","system":"自动驾驶系统","part":"相机-周视 v1.0","name":"清洗相机","cycle":"day","standard":"表面无灰尘、水分、手印等","actionType":"清洗","method":"手动擦拭","tools":"抹布","sourceNo":52,"partNumber":"9E4120201B","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-53","system":"自动驾驶系统","part":"96线补盲雷达","name":"清洗雷达","cycle":"day","standard":"表面无灰尘、水分、手印等","actionType":"清洗","method":"手动擦拭","tools":"抹布","sourceNo":53,"partNumber":"9F4120103A","partVersion":"A","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-54","system":"自动驾驶系统","part":"相机- 红绿灯 v1.0","name":"清洗相机","cycle":"day","standard":"表面无灰尘、水分、手印等","actionType":"清洗","method":"手动擦拭","tools":"抹布","sourceNo":54,"partNumber":"9E4120203D","partVersion":"A","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-55","system":"整车","part":"X1-SW-V3.1","name":"清洗整车外观面","cycle":"day","standard":"外观面、前后仓体无灰尘堆积","actionType":"清洗","method":"水枪清洗","tools":"高压水枪","sourceNo":55,"partNumber":"G200000000","partVersion":"A","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-56","system":"整车","part":"X1-SW-V3.1","name":"换电","cycle":"day","standard":"车辆上电正常","actionType":"更换","method":"目视","tools":"移动运维车","sourceNo":56,"partNumber":"G200000000","partVersion":"A","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-57","system":"整车","part":"X1-SW-V3.1","name":"加水","cycle":"day","standard":"水箱液位显示100%","actionType":"加注","method":"目视","tools":"移动运维车","sourceNo":57,"partNumber":"G200000000","partVersion":"A","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-58","system":"整车","part":"X1-SW-V3.1","name":"中途清理垃圾","cycle":"day","standard":"垃圾箱内无垃圾残留","actionType":"清理","method":"目视","tools":"T2+专用垃圾袋","sourceNo":58,"partNumber":"G200000000","partVersion":"A","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"日"},
    {"id":"x1-59","system":"滚刷系统","part":"滚刷-V-D350 V1.0","name":"滚刷接地是否正常","cycle":"two-days","standard":"滚刷接地宽度70-90mm","actionType":"检查","method":"车辆停止在潮湿路面，启动滚刷，转动60s，测量水印宽度","tools":"卷尺","sourceNo":59,"partNumber":"G22330600A","partVersion":"C","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"两日"},
    {"id":"x1-60","system":"滚刷系统","part":"滚刷侧边胶皮","name":"更换侧面胶皮","cycle":"week","standard":"","actionType":"更换","method":"","tools":"","sourceNo":60,"partNumber":"G22330003A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"周"},
    {"id":"x1-61","system":"水路系统","part":"水过滤器","name":"清洗滤网","cycle":"week","standard":"滤网无异物附着","actionType":"清洗","method":"水龙头清洗","tools":"","sourceNo":61,"partNumber":"G22220702A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"周"},
    {"id":"x1-62","system":"三轮线控底盘","part":"X1-SW-V3.1-三轮线控底盘V1_底盘前轮结构装置 V1.0","name":"左右两侧的前轮螺母有无松动","cycle":"week","standard":"左右两个前轮螺母紧固，无松动，紧固扭矩280~300N.m","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":62,"partNumber":"G21310200A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"周"},
    {"id":"x1-63","system":"三轮线控底盘","part":"右前制动器转接支架焊合","name":"右前制动器转接支架焊合紧固螺栓有无松动","cycle":"week","standard":"螺栓无松动，紧固扭矩80N.m±5","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":63,"partNumber":"G21350170A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"周"},
    {"id":"x1-64","system":"三轮线控底盘","part":"减振器-液压-L457-C34 V1.0","name":"前减振器状态是否正常","cycle":"week","standard":"无漏油、破损开裂\n减振高度一致，车身高度左右误差小于2mm","actionType":"检查","method":"卷尺测量车身左右离地高度，偏差接近","tools":"卷尺","sourceNo":64,"partNumber":"G11290501A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"周"},
    {"id":"x1-65","system":"三轮线控底盘","part":"减振器-液压-L340-C21.5 V1.0","name":"后减振器状态是否正常","cycle":"week","standard":"无漏油、破损开裂\n减振高度一致，车身高度左右误差小于2mm","actionType":"检查","method":"卷尺测量车身左右离地高度，偏差接近","tools":"卷尺","sourceNo":65,"partNumber":"G21291500A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"周"},
    {"id":"x1-66","system":"边刷系统","part":"边刷-D450-0.8-GN V1.0","name":"边刷刷毛长度符合清扫要求","cycle":"week","standard":"边刷刷毛长度不小于130mm","actionType":"检查","method":"卷尺测量刷毛有效长度正常","tools":"卷尺","sourceNo":66,"partNumber":"G321415017","partVersion":"A","judge":"运维员","disposition":"更换","methodUrl":"","sourceNotes":"","sourceCycle":"周"},
    {"id":"x1-67","system":"滚刷系统","part":"滚刷-V-D350 V1.0","name":"滚刷刷毛长度符合清扫要求","cycle":"week","standard":"滚刷刷毛长度不小于90mm，偏磨差值不大于3mm","actionType":"检查","method":"卷尺测量刷毛有效长度正常","tools":"卷尺","sourceNo":67,"partNumber":"G22330600A","partVersion":"C","judge":"运维员","disposition":"更换","methodUrl":"","sourceNotes":"","sourceCycle":"周"},
    {"id":"x1-68","system":"滚刷系统","part":"滚刷骨架焊合","name":"清理滚刷内部淤泥","cycle":"week","standard":"滚刷骨架内壁无淤泥堆积","actionType":"清理","method":"专用铲清理淤泥","tools":"专用铲","sourceNo":68,"partNumber":"G22330100A","partVersion":"C","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"周"},
    {"id":"x1-69","system":"滚刷系统","part":"前过滤箱","name":"清理前过滤箱内灰尘","cycle":"week","standard":"前过滤箱内壁无灰尘堆积","actionType":"清理","method":"吸尘器吸拾内壁灰尘","tools":"吸尘器","sourceNo":69,"partNumber":"G22360101B","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"周"},
    {"id":"x1-70","system":"滚刷系统","part":"鄂板总成","name":"清理鄂板处淤泥","cycle":"week","standard":"运动顺畅，无卡滞，无淤泥堆积","actionType":"清洗","method":"水枪清洗","tools":"高压水枪","sourceNo":70,"partNumber":"G22330400A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"周"},
    {"id":"x1-71","system":"水路系统","part":"自清洁水壶总成","name":"自清洁水箱玻璃水量是否正常","cycle":"week","standard":"满箱（以加注口处看到玻璃水为参考）","actionType":"检查","method":"目视","tools":"","sourceNo":71,"partNumber":"G22220910A","partVersion":"B","judge":"运维员","disposition":"加注","methodUrl":"","sourceNotes":"","sourceCycle":"周"},
    {"id":"x1-72","system":"滚刷系统","part":"滚刷-V-D350 V1.0","name":"更换滚刷","cycle":"two-weeks","standard":"","actionType":"更换","method":"","tools":"棘轮扳手","sourceNo":72,"partNumber":"G22330600A","partVersion":"C","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"两周"},
    {"id":"x1-73","system":"边刷系统","part":"边刷-D450-0.8-GN V1.0","name":"更换边刷","cycle":"three-weeks","standard":"","actionType":"更换","method":"","tools":"棘轮扳手","sourceNo":73,"partNumber":"G321415017","partVersion":"A","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"三周"},
    {"id":"x1-74","system":"三轮线控底盘","part":"右制动钳总成","name":"清理卡钳内异物","cycle":"month","standard":"卡钳无异物附着","actionType":"清理","method":"水枪清洗","tools":"高压水枪","sourceNo":74,"partNumber":"G01350100B","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"月"},
    {"id":"x1-75","system":"滚刷系统","part":"滤筒-褶式-D230/L300/2.65 V1.0","name":"滤筒表面积灰/破损是否严重","cycle":"two-months","standard":"滤筒褶皱内无大量灰尘结块、无破损","actionType":"清理","method":"拆卸滤筒，专用工具清理","tools":"滤筒专用装置","sourceNo":75,"partNumber":"G22360126A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"两月"},
    {"id":"x1-76","system":"滚刷系统","part":"鄂板胶皮","name":"更换鄂板胶皮","cycle":"two-months","standard":"","actionType":"更换","method":"","tools":"棘轮扳手","sourceNo":76,"partNumber":"G22330401A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"两月"},
    {"id":"x1-77","system":"滚刷系统","part":"垃圾箱前安装支架","name":"垃圾箱紧固螺栓是否松动","cycle":"quarter","standard":"紧固扭矩6N.m±1","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":77,"partNumber":"G22160001A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-78","system":"滚刷系统","part":"垃圾箱后安装支架","name":"垃圾箱紧固螺栓是否松动","cycle":"quarter","standard":"紧固扭矩6N.m±1","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":78,"partNumber":"G22160002A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-79","system":"滚刷系统","part":"滚刷左安装支架焊合","name":"滚刷骨架紧固螺栓/螺母是否松动","cycle":"quarter","standard":"M10：45N.m±5；M6：10N.m±1","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":79,"partNumber":"G22330130A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-80","system":"滚刷系统","part":"滚刷右安装支架焊合","name":"滚刷骨架紧固螺栓/螺母是否松动","cycle":"quarter","standard":"M10：45N.m±5；M6：10N.m±1","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":80,"partNumber":"G22330140A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-81","system":"滚刷系统","part":"过滤连杆铰链R","name":"铰链紧固螺栓是否松动","cycle":"quarter","standard":"紧固扭矩6N.m±1","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":81,"partNumber":"G22360137A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-82","system":"滚刷系统","part":"过滤连杆铰链L","name":"铰链紧固螺栓是否松动","cycle":"quarter","standard":"紧固扭矩6N.m±1","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":82,"partNumber":"G223601030","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-83","system":"滚刷系统","part":"滤筒-褶式-D230/L300/2.65 V1.0","name":"更换","cycle":"quarter","standard":"更换滤筒","actionType":"更换","method":"","tools":"内六角扳手","sourceNo":83,"partNumber":"G22360126A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-84","system":"三轮线控底盘","part":"左下摆臂焊合","name":"摆臂焊合紧固螺母是否松动","cycle":"quarter","standard":"M20：130N.m±5，M12：80N.m±5","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":84,"partNumber":"G21291101A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-85","system":"三轮线控底盘","part":"右下摆臂焊合","name":"摆臂焊合紧固螺母是否松动","cycle":"quarter","standard":"M20：130N.m±5，M12：80N.m±5","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":85,"partNumber":"G21291114A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-86","system":"三轮线控底盘","part":"制动器-电子液压-48-8000 V2.0","name":"EHB制动压力是否正常","cycle":"quarter","standard":"制动压力10Mpa","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":86,"partNumber":"G21357501B","partVersion":"C","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-87","system":"三轮线控底盘","part":"轮胎-橡胶实心-400-方形-六边形轮辋 V1.0","name":"轮胎固定螺栓是否松动","cycle":"quarter","standard":"紧固扭矩35N.m±3","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":87,"partNumber":"G11310102A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"后轮","sourceCycle":"季"},
    {"id":"x1-88","system":"三轮线控底盘","part":"M6搭铁螺钉","name":"搭铁螺母是否松动","cycle":"quarter","standard":"紧固扭矩6-8N.m","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":88,"partNumber":"TLFL020211A","partVersion":"/","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-89","system":"三轮线控底盘","part":"扫盘支架焊合","name":"扫盘支架焊合紧固螺栓是否松动","cycle":"quarter","standard":"紧固扭矩25N.m±3","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":89,"partNumber":"G21261278B","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-90","system":"电气系统","part":"蓄电池-LFP-12.8-30 v1.0","name":"蓄电池工作是否正常","cycle":"quarter","standard":"电压不低于12V","actionType":"检查","method":"万能表检测电压正常","tools":"万能表","sourceNo":90,"partNumber":"G03370301A","partVersion":"C","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-91","system":"电气系统","part":"X1-SW-V3.1-电气系统 V1.0","name":"CAN电压是否正常","cycle":"quarter","standard":"3.5>CAN_H电压>2.5\n2.5>CAN_L电压>1.5","actionType":"检查","method":"","tools":"","sourceNo":91,"partNumber":"G239200000","partVersion":"B","judge":"","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-92","system":"侧抽式换电系统","part":"动力电池-LFP-51.2-210 v2.1","name":"动力电池工作是否正常\n进行充放电维护","cycle":"quarter","standard":"电压不低于49.6V","actionType":"检查","method":"","tools":"","sourceNo":92,"partNumber":"G232101000","partVersion":"B","judge":"","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-93","system":"侧抽式换电系统","part":"X1-SW-V3.1-侧抽式换电系统 V1.0","name":"动力带电池紧固螺栓无松动","cycle":"quarter","standard":"紧固扭矩25N.m±3","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":93,"partNumber":"G239100000","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-94","system":"边刷系统","part":"左扫盘电机支架","name":"左扫盘电机支架紧固螺栓是否松动","cycle":"quarter","standard":"紧固扭矩25N.m±3","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":94,"partNumber":"G22141506A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-95","system":"边刷系统","part":"X1-SW-V3.1-边刷系统 V1-接地自调整结构 V1.0","name":"清理回正结构内部异物","cycle":"quarter","standard":"回正结构内部无异物","actionType":"清理","method":"扫盘展收正常","tools":"棘轮扳手","sourceNo":95,"partNumber":"G221400000","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-96","system":"白车身系统","part":"LH-79-114-97-00-R-V1.0","name":"连杆铰链固定螺栓是否松动","cycle":"quarter","standard":"紧固扭矩6N.m±1","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":96,"partNumber":"G22320431A","partVersion":"C","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-97","system":"白车身系统","part":"隔断过滤器","name":"清理过滤灰尘","cycle":"quarter","standard":"褶皱内无大量灰尘结块、无破损","actionType":"清理","method":"吹风机清理灰尘","tools":"吹风机","sourceNo":97,"partNumber":"G22320475A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-98","system":"自动驾驶系统","part":"X1-SW-V3.1-自动驾驶系统 V1.0","name":"雷达、相机紧固螺栓是否松动","cycle":"quarter","standard":"紧固扭矩1.3N.m±0.1","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":98,"partNumber":"G245200000","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-99","system":"自动驾驶系统","part":"X1-SW-V3.1-自动驾驶系统 V1.0","name":"雷达、相机标定","cycle":"quarter","standard":"","actionType":"标定","method":"","tools":"","sourceNo":99,"partNumber":"G245200000","partVersion":"B","judge":"","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"季"},
    {"id":"x1-100","system":"边刷系统","part":"车架连接支架焊合","name":"扫盘机构紧固螺栓是否松动","cycle":"half-year","standard":"紧固扭矩10N.m±1","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":100,"partNumber":"G22141100A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"半年"},
    {"id":"x1-101","system":"边刷系统","part":"工程塑料法兰轴套","name":"更换轴套","cycle":"half-year","standard":"连杆浮动正常，无松垮","actionType":"更换","method":"扫盘工作正常","tools":"棘轮扳手","sourceNo":101,"partNumber":"TLFL070208A","partVersion":"/","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"半年"},
    {"id":"x1-102","system":"边刷系统","part":"上轴套","name":"更换轴套","cycle":"half-year","standard":"扫盘转动顺畅、无卡滞","actionType":"更换","method":"扫盘工作正常","tools":"棘轮扳手","sourceNo":102,"partNumber":"G22141513A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"半年"},
    {"id":"x1-103","system":"边刷系统","part":"下轴套","name":"更换轴套","cycle":"half-year","standard":"扫盘转动顺畅、无卡滞","actionType":"更换","method":"扫盘工作正常","tools":"棘轮扳手","sourceNo":103,"partNumber":"G22141514A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"半年"},
    {"id":"x1-104","system":"滚刷系统","part":"蜗壳盖板焊合","name":"蜗壳盖板焊合紧固螺栓是否松动","cycle":"half-year","standard":"紧固扭矩6N.m±1","actionType":"检查","method":"扭力扳手检查扭矩正常","tools":"扭力扳手","sourceNo":104,"partNumber":"G22180020B","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"半年"},
    {"id":"x1-105","system":"滚刷系统","part":"塑料轴承","name":"更换轴套","cycle":"half-year","standard":"后门锁钩运行正常，无松垮","actionType":"更换","method":"后门锁紧正常","tools":"棘轮扳手","sourceNo":105,"partNumber":"G22160003A","partVersion":"B","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"半年"},
    {"id":"x1-106","system":"电气系统","part":"X1-SW-V3.1-电气系统 V1-高低压线束 V1.0","name":"线束接插件、线束连接点是否正常","cycle":"half-year","standard":"连接点无松动","actionType":"检查","method":"连接点无松动","tools":"","sourceNo":106,"partNumber":"G23400200A","partVersion":"B","judge":"运维员","disposition":"调整","methodUrl":"","sourceNotes":"","sourceCycle":"半年"},
    {"id":"x1-107","system":"三轮线控底盘","part":"制动液","name":"更换制动液","cycle":"year","standard":"","actionType":"更换","method":"","tools":"专用加注工具","sourceNo":107,"partNumber":"FQ8620001","partVersion":"A","judge":"运维员","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"年"},
    {"id":"x1-108","system":"自动驾驶系统","part":"X1-SW-V3.1-自动驾驶系统 V1.0","name":"整机雷达、相机联合标定","cycle":"year","standard":"","actionType":"标定","method":"","tools":"","sourceNo":108,"partNumber":"G245200000","partVersion":"B","judge":"","disposition":"无","methodUrl":"","sourceNotes":"","sourceCycle":"年"},
  ];
  // X1-SW 清单的执行编排信息：检查方式与城市管家移动端同源清单对齐。
  // 检查方式编码按 x1-1 ~ x1-108 顺序对应：m=人工检查 c=控车检查 s=车辆自检。
  const x1StageCodes='mmmmccmmmccmmsssccmmmsmmmssssmmssmmcmmcmssmmmmmcmmmmmmmmmmcmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm';
  // 人工检查组沿用现场作业区命名，两侧可直接对照；仅人工检查项归属分组。
  const x1ManualGroups=[{id:'mg-body',name:'车身与感知',order:0},{id:'mg-power',name:'电气与舱门',order:1},{id:'mg-water',name:'水路与加注口',order:2},{id:'mg-tire',name:'轮胎与底盘',order:3},{id:'mg-brush',name:'边刷作业区',order:4},{id:'mg-roll',name:'滚刷与后仓',order:5}];
  const x1GroupItems={
    'mg-body':['x1-49','x1-50','x1-51','x1-52','x1-53','x1-54','x1-55','x1-56','x1-57','x1-58','x1-92','x1-93','x1-98','x1-99','x1-108'],
    'mg-power':['x1-40','x1-43','x1-44','x1-45','x1-46','x1-47','x1-90','x1-91','x1-96','x1-97','x1-106'],
    'mg-water':['x1-37','x1-38','x1-61','x1-71'],
    'mg-tire':['x1-1','x1-2','x1-3','x1-4','x1-7','x1-8','x1-9','x1-62','x1-63','x1-64','x1-65','x1-74','x1-84','x1-85','x1-86','x1-87','x1-88','x1-89','x1-107'],
    'mg-brush':['x1-12','x1-13','x1-66','x1-73','x1-94','x1-95','x1-100','x1-101','x1-102','x1-103'],
    'mg-roll':['x1-19','x1-20','x1-21','x1-23','x1-24','x1-25','x1-30','x1-31','x1-34','x1-35','x1-60','x1-67','x1-68','x1-69','x1-70','x1-72','x1-75','x1-76','x1-77','x1-78','x1-79','x1-80','x1-81','x1-82','x1-83','x1-104','x1-105']
  };
  const x1ItemIndex=Object.fromEntries(x1Items.map((x,i)=>[x.id,i]));
  const x1GroupByItem=Object.fromEntries(Object.entries(x1GroupItems).flatMap(([g,ids])=>ids.map(id=>[id,g])));
  const x1StageOf=id=>{const c=x1StageCodes[x1ItemIndex[id]]||'m';return c==='s'?'vehicle-self':c==='c'?'control-check':'manual';};
  // 补齐检查环节与人工检查组；原清单字段保持不变。
  const enrichX1Items=list=>list.map(x=>{
    const checkStage=x1StageOf(x.id);
    const manualGroupId=checkStage==='manual'?(x1GroupByItem[x.id]||''):'';
    return {...x,checkStage,manualGroupId,manualGroupName:x1ManualGroups.find(g=>g.id===manualGroupId)?.name||''};
  });
  seeds[0]={...seeds[0],name:'X1-SW 全周期运维检查标准',models:['独角兽'],items:enrichX1Items(x1Items),manualGroups:x1ManualGroups,sourceFile:'X1-SW维保清单.xlsx',sourceSheet:'Sheet1',notes:'依据 X1-SW 维保清单 Sheet1 配置，覆盖十种周期；原清单缺失判定标准需补充后保存。'};
  // 任务样例：快照取自 X1-SW 检查标准，覆盖六种任务状态，含结果来源、异常处置与执行留痕。
  const SCAN=(at,actor,distance)=>({at,source:'task',distance,actor});
  const legacyPlan={id:'plan-day-legacy',name:'麒麟清扫车日常运维检查标准',models:['麒麟清扫车'],preTrip:true,items:dayItems};
  tasks=[
    // 待开始：任务已生成，尚未开始执行，无结果与执行留痕。
    task('WH202610180013',seeds[0],'week',v2,'2026-10-18','待开始'),
    task('WH202610170001',seeds[0],'day',v1,'2026-10-17','待开始'),
    task('WH202610170014',seeds[0],'two-weeks',v1,'2026-10-17','待开始'),
    task('WH202610170015',seeds[0],'month',v3,'2026-10-17','待开始'),
    // 已完成：全部检查通过，现场判定车辆可用；含核验记录与一次批量确认。
    task('WH202610170002',seeds[0],'day',v2,'2026-10-17','已完成',{
      who:'张强',role:'项目经理',started:'2026-10-17 07:05',completed:'2026-10-17 07:45',conclusion:'usable',
      scan:SCAN('2026-10-17 07:05','张强',3),
      batches:[{id:'B2026101702',scope:'manual',group:'滚刷与后仓',itemIds:['x1-19','x1-20','x1-21','x1-23'],confirmedBy:'张强',confirmedAt:'2026-10-17 07:32',status:'active'}],
      profile:{allNormal:true,batch:['x1-19','x1-20','x1-21','x1-23']}
    }),
    // 进行中：三类检查环节均有结果，含车端异常人工确认、车端未返回转人工、两项异常与一次批量确认。
    task('WH202610170003',seeds[0],'day',v3,'2026-10-17','进行中',{
      who:'陈志远',role:'项目经理',started:'2026-10-17 09:10',
      scan:SCAN('2026-10-17 09:05','陈志远',5),
      batches:[{id:'B2026101703',scope:'manual',group:'滚刷与后仓',itemIds:['x1-30','x1-31','x1-34'],confirmedBy:'陈志远',confirmedAt:'2026-10-17 09:31',status:'active'}],
      profile:{allNormal:true,
        batch:['x1-30','x1-31','x1-34'],
        pending:['x1-24','x1-25','x1-35','x1-49','x1-50'],
        vehicleIssues:[
          {id:'x1-26',type:'abnormal',source:'manual'},
          {id:'x1-28',type:'unreturned',source:'manual'}
        ],
        issues:[
          {id:'x1-1',note:'胎面沟槽深度实测 0.8mm，低于标准 1mm，需更换轮胎。',media:2,by:'陈志远',at:'2026-10-17 09:16',
            issue:{status:'pending',note:'现场已记录，待更换轮胎。',handler:'陈志远',updatedAt:'2026-10-17 09:16',history:[
              {action:'登记异常',note:'胎面沟槽深度实测 0.8mm，低于标准 1mm，需更换轮胎。',measure:'',actor:'陈志远',at:'2026-10-17 09:16'}]}},
          {id:'x1-43',note:'蓄电池端子有氧化物，已清理后核对连接情况。',media:1,by:'陈志远',at:'2026-10-17 09:24',
            issue:{status:'reported',note:'已报修，等待售后处理。',measure:'维修',handler:'陈志远',updatedAt:'2026-10-17 09:26',history:[
              {action:'登记异常',note:'蓄电池端子有氧化物，已清理后核对连接情况。',measure:'',actor:'陈志远',at:'2026-10-17 09:24'},
              {action:'发起报修',note:'BX-1760021：蓄电池端子有氧化物，需售后处理。',measure:'维修',actor:'陈志远',at:'2026-10-17 09:26'}]},
            repair:{no:'BX-1760021',status:'submitted',description:'蓄电池端子有氧化物',createdAt:'2026-10-17 09:26',reporter:'陈志远'}}
        ]}
    }),
    // 逾期：非日例保到期未完成，逾期期间已执行并登记一项异常。
    task('WH202610160004',seeds[0],'two-days',v3,'2026-10-16','逾期',{
      who:'陈志远',role:'项目经理',started:'2026-10-16 17:35',
      scan:SCAN('2026-10-16 17:30','陈志远',8),
      profile:{issues:[{id:'x1-59',note:'滚刷接地宽度实测 65mm，低于标准 70-90mm，需调整间隙。',media:1,by:'陈志远',at:'2026-10-16 17:42',
        issue:{status:'pending',note:'待调整滚刷离地间隙后复测。',handler:'陈志远',updatedAt:'2026-10-16 17:42',history:[{action:'登记异常',note:'滚刷接地宽度实测 65mm，低于标准 70-90mm，需调整间隙。',measure:'',actor:'陈志远',at:'2026-10-16 17:42'}]}}]}
    }),
    // 已失效：日例保未在有效期内开始，任务失效且不可再次执行。
    task('WH202610160005',seeds[0],'day',v1,'2026-10-16','已失效'),
    // 待开始：季度维护任务已生成，等待现场开始执行。
    task('WH202610160016',seeds[0],'quarter',v2,'2026-10-16','待开始'),
    // 已完成：含两项异常已处置（其中一项无法执行）与报修单，现场判定车辆不可用。
    task('WH202610150006',seeds[0],'quarter',v1,'2026-10-15','已完成',{
      who:'李明',role:'安全员',started:'2026-10-16 14:30',completed:'2026-10-16 15:20',conclusion:'unusable',
      scan:SCAN('2026-10-16 14:25','李明',2),
      profile:{allNormal:true,
        issues:[
          {id:'x1-77',note:'垃圾箱前安装支架紧固螺栓有松动迹象，需复紧后复核。',media:2,by:'李明',at:'2026-10-16 14:48',
            issue:{status:'resolved',measure:'调整',note:'按标准扭矩复紧并复核，紧固状态正常。',handler:'李明',updatedAt:'2026-10-16 15:02',history:[
              {action:'登记异常',note:'垃圾箱前安装支架紧固螺栓有松动迹象，需复紧后复核。',measure:'',actor:'李明',at:'2026-10-16 14:48'},
              {action:'发起报修',note:'BX-1759987：垃圾箱前安装支架紧固螺栓松动。',measure:'维修',actor:'李明',at:'2026-10-16 14:50'},
              {action:'录入处置结果',note:'按标准扭矩复紧并复核，紧固状态正常。',measure:'调整',actor:'李明',at:'2026-10-16 15:02'}]},
            repair:{no:'BX-1759987',status:'repaired',description:'垃圾箱前安装支架紧固螺栓松动',createdAt:'2026-10-16 14:50',reporter:'李明',outcome:'按标准扭矩 45N.m 复紧，复核无松动'}},
          {id:'x1-83',note:'现场无适配轴承备件，无法完成更换。',media:0,unable:true,by:'李明',at:'2026-10-16 14:52',
            issue:{status:'resolved',measure:'维修',note:'已提交备件申请，待到货后由售后更换。',handler:'李明',updatedAt:'2026-10-16 15:10',history:[
              {action:'登记异常',note:'现场无适配轴承备件，无法完成更换。',measure:'',actor:'李明',at:'2026-10-16 14:52'},
              {action:'录入处置结果',note:'已提交备件申请，待到货后由售后更换。',measure:'维修',actor:'李明',at:'2026-10-16 15:10'}]}}
        ]}
    }),
    // 待开始：三周维护任务已生成，等待现场开始执行。
    task('WH202610150017',seeds[0],'three-weeks',v3,'2026-10-15','待开始'),
    // 逾期完成：逾期后完成执行，异常已处置并关联报修单，现场判定车辆不可用。
    task('WH202610140007',seeds[0],'two-days',v3,'2026-10-14','逾期完成',{
      who:'王芳',role:'安全员',started:'2026-10-17 08:40',completed:'2026-10-17 09:20',conclusion:'unusable',
      scan:SCAN('2026-10-17 08:35','王芳',6),
      profile:{issues:[{id:'x1-59',note:'滚刷接地宽度不足，需调整间隙后复测。',media:2,by:'王芳',at:'2026-10-17 08:52',
        issue:{status:'resolved',measure:'调整',note:'调整滚刷离地间隙后复测，接地宽度 78mm，符合标准。',handler:'王芳',updatedAt:'2026-10-17 09:12',history:[
          {action:'登记异常',note:'滚刷接地宽度不足，需调整间隙后复测。',measure:'',actor:'王芳',at:'2026-10-17 08:52'},
          {action:'发起报修',note:'BX-1760110：滚刷接地宽度不足，需调整间隙。',measure:'维修',actor:'王芳',at:'2026-10-17 08:55'},
          {action:'录入处置结果',note:'调整滚刷离地间隙后复测，接地宽度 78mm，符合标准。',measure:'调整',actor:'王芳',at:'2026-10-17 09:12'}]},
        repair:{no:'BX-1760110',status:'repaired',description:'滚刷接地宽度不足，需调整间隙',createdAt:'2026-10-17 08:55',reporter:'王芳',outcome:'调整后复测 78mm，符合标准'}}]}
    }),
    // 已完成：半年度维护全部通过。
    task('WH202610130008',seeds[0],'half-year',v2,'2026-10-13','已完成',{
      who:'张强',role:'项目经理',started:'2026-10-13 10:20',completed:'2026-10-13 11:10',conclusion:'usable',
      scan:SCAN('2026-10-13 10:15','张强',4),
      profile:{allNormal:true}
    }),
    // 已完成：年度维护全部通过。
    task('WH202610120009',seeds[0],'year',v1,'2026-10-12','已完成',{
      who:'张强',role:'项目经理',started:'2026-10-12 15:30',completed:'2026-10-12 16:15',conclusion:'usable',
      scan:SCAN('2026-10-12 15:25','张强',3),
      profile:{allNormal:true}
    }),
    // 已失效：旧版快照任务，原检查标准已删除且缺少检查环节等新字段。
    task('WH202610110010',legacyPlan,'day',v2,'2026-10-11','已失效'),
    // 已完成：日例保全部通过。
    task('WH202610100011',seeds[0],'day',v1,'2026-10-10','已完成',{
      who:'李明',role:'安全员',started:'2026-10-10 07:05',completed:'2026-10-10 07:30',conclusion:'usable',
      scan:SCAN('2026-10-10 07:05','李明',2),
      profile:{allNormal:true}
    }),
    // 已完成：周维护含一项异常已处置。
    task('WH202610090012',seeds[0],'week',v2,'2026-10-09','已完成',{
      who:'张强',role:'项目经理',started:'2026-10-09 09:50',completed:'2026-10-09 10:45',conclusion:'usable',
      scan:SCAN('2026-10-09 09:45','张强',5),
      profile:{allNormal:true,
        issues:[{id:'x1-71',note:'自清洁水箱玻璃水量偏低，已现场补水并复核。',media:1,by:'张强',at:'2026-10-09 10:12',
          issue:{status:'resolved',measure:'加注',note:'已补水至标准水位并复核。',handler:'张强',updatedAt:'2026-10-09 10:24',history:[
            {action:'登记异常',note:'自清洁水箱玻璃水量偏低，已现场补水并复核。',measure:'',actor:'张强',at:'2026-10-09 10:12'},
            {action:'录入处置结果',note:'已补水至标准水位并复核。',measure:'加注',actor:'张强',at:'2026-10-09 10:24'}]}}]}
    })
  ];
  // 车辆资产详情－维保信息演示数据：补充演示车 2026-11～12 的近期周期运维任务，车辆详情与台账同源。
  const v1RecentTask=(id,cycle,date,status,cfg={})=>task(id,seeds[0],cycle,v1,date,status,cfg);
  const v1Done=(started,completed,who='李明',role='安全员')=>({who,role,started,completed,conclusion:'usable',scan:SCAN(started,who,2),profile:{allNormal:true}});
  tasks.push(
    // 2026-11：日例保按实际点检日抽样，含短/中/长周期任务、逾期完成、失效与取消。
    v1RecentTask('WH202611010001','day','2026-11-01','已完成',v1Done('2026-11-01 07:10','2026-11-01 07:32')),
    v1RecentTask('WH202611010002','month','2026-11-01','已完成',v1Done('2026-11-01 08:00','2026-11-01 09:10','张强','项目经理')),
    v1RecentTask('WH202611030003','week','2026-11-03','已完成',v1Done('2026-11-03 08:20','2026-11-03 09:05','陈志远','项目经理')),
    v1RecentTask('WH202611040004','day','2026-11-04','已完成',v1Done('2026-11-04 07:05','2026-11-04 07:28')),
    v1RecentTask('WH202611050005','half-year','2026-11-05','已完成',v1Done('2026-11-05 09:00','2026-11-05 11:20','张强','项目经理')),
    v1RecentTask('WH202611060006','day','2026-11-06','已完成',v1Done('2026-11-06 07:15','2026-11-06 07:40')),
    v1RecentTask('WH202611090007','day','2026-11-09','已完成',v1Done('2026-11-09 07:08','2026-11-09 07:30')),
    v1RecentTask('WH202611100008','week','2026-11-10','已完成',v1Done('2026-11-10 08:10','2026-11-10 08:55','王芳','项目经理')),
    v1RecentTask('WH202611110009','day','2026-11-11','已完成',v1Done('2026-11-11 07:12','2026-11-11 07:35')),
    v1RecentTask('WH202611120010','day','2026-11-12','已失效'),
    v1RecentTask('WH202611130011','day','2026-11-13','已完成',v1Done('2026-11-13 07:06','2026-11-13 07:26')),
    v1RecentTask('WH202611160012','day','2026-11-16','已完成',v1Done('2026-11-16 07:18','2026-11-16 07:42')),
    v1RecentTask('WH202611170013','week','2026-11-17','逾期完成',v1Done('2026-11-24 08:30','2026-11-24 09:15','陈志远','项目经理')),
    v1RecentTask('WH202611180014','day','2026-11-18','已完成',v1Done('2026-11-18 07:09','2026-11-18 07:31')),
    v1RecentTask('WH202611190015','day','2026-11-19','已取消'),
    v1RecentTask('WH202611200016','day','2026-11-20','已完成',v1Done('2026-11-20 07:11','2026-11-20 07:34')),
    v1RecentTask('WH202611230017','day','2026-11-23','已完成',v1Done('2026-11-23 07:07','2026-11-23 07:29')),
    v1RecentTask('WH202611240018','week','2026-11-24','已完成',v1Done('2026-11-24 08:00','2026-11-24 08:45','张强','项目经理')),
    v1RecentTask('WH202611250019','day','2026-11-25','已完成',v1Done('2026-11-25 07:14','2026-11-25 07:36')),
    v1RecentTask('WH202611270020','day','2026-11-27','已完成',v1Done('2026-11-27 07:10','2026-11-27 07:33')),
    v1RecentTask('WH202611300021','day','2026-11-30','已完成',v1Done('2026-11-30 07:05','2026-11-30 07:27')),
    // 2026-12：覆盖已完成、逾期完成、进行中、待开始、逾期、已失效，以及日/短/中/长四类任务。
    v1RecentTask('WH202612010022','day','2026-12-01','已完成',v1Done('2026-12-01 07:08','2026-12-01 07:30')),
    v1RecentTask('WH202612010023','month','2026-12-01','已完成',v1Done('2026-12-01 08:00','2026-12-01 09:05','张强','项目经理')),
    v1RecentTask('WH202612020024','day','2026-12-02','已完成',v1Done('2026-12-02 07:12','2026-12-02 07:34')),
    v1RecentTask('WH202612030025','day','2026-12-03','已完成',v1Done('2026-12-03 07:06','2026-12-03 07:28')),
    v1RecentTask('WH202612030026','year','2026-12-03','已完成',v1Done('2026-12-03 09:00','2026-12-03 11:30','张强','项目经理')),
    v1RecentTask('WH202612040027','day','2026-12-04','已完成',v1Done('2026-12-04 07:10','2026-12-04 07:32')),
    v1RecentTask('WH202612050028','day','2026-12-05','已完成',v1Done('2026-12-05 07:07','2026-12-05 07:29')),
    v1RecentTask('WH202612050029','half-year','2026-12-05','已完成',v1Done('2026-12-05 09:10','2026-12-05 11:15','陈志远','项目经理')),
    v1RecentTask('WH202612060030','day','2026-12-06','已完成',v1Done('2026-12-06 07:15','2026-12-06 07:38')),
    v1RecentTask('WH202612070031','day','2026-12-07','已完成',v1Done('2026-12-07 07:09','2026-12-07 07:31')),
    v1RecentTask('WH202612070032','week','2026-12-07','逾期'),
    v1RecentTask('WH202612080033','day','2026-12-08','已完成',v1Done('2026-12-08 07:11','2026-12-08 07:33')),
    v1RecentTask('WH202612090034','day','2026-12-09','已完成',v1Done('2026-12-09 07:06','2026-12-09 07:27')),
    v1RecentTask('WH202612100035','day','2026-12-10','已完成',v1Done('2026-12-10 07:13','2026-12-10 07:35')),
    v1RecentTask('WH202612100036','quarter','2026-12-10','待开始'),
    v1RecentTask('WH202612110037','day','2026-12-11','已失效'),
    v1RecentTask('WH202612120038','day','2026-12-12','已完成',v1Done('2026-12-12 07:08','2026-12-12 07:30')),
    v1RecentTask('WH202612130039','day','2026-12-13','逾期完成',v1Done('2026-12-14 08:00','2026-12-14 08:18','王芳','项目经理')),
    v1RecentTask('WH202612140040','day','2026-12-14','进行中',{who:'陈志远',role:'项目经理',started:'2026-12-14 08:05'}),
    v1RecentTask('WH202612140041','week','2026-12-14','待开始')
  );
  // 任务级作业准备：工具取自检查项使用工具；物料取自动作类型为更换的检查项，件号与版本随快照带出。
  const x1MaterialQty={25:{qty:1,unit:'件'},60:{qty:1,unit:'件'},72:{qty:1,unit:'件'},73:{qty:1,unit:'件'},76:{qty:1,unit:'件'},83:{qty:1,unit:'件'},101:{qty:1,unit:'件'},102:{qty:1,unit:'件'},103:{qty:1,unit:'件'},105:{qty:1,unit:'件'},107:{qty:1,unit:'瓶'}};
  const taskTools=t=>{const seen=new Set(),out=[];(t.items||[]).forEach(x=>tagValues(x.tools).forEach(v=>{if(v&&!seen.has(v)){seen.add(v);out.push(v);}}));return out;};
  const taskMaterials=t=>(t.items||[]).filter(x=>x.actionType==='更换').map(x=>{const m=x1MaterialQty[x.sourceNo]||{qty:1,unit:'件'};return {sourceNo:x.sourceNo,itemId:x.id,name:x.part,partNumber:x.partNumber,version:x.partVersion,qty:m.qty,unit:m.unit,system:x.system,sourceItem:x.name};});
  const isOriginalSource=p=>p.sourceFile===seeds[0].sourceFile&&p.sourceSheet==='V3.1'&&p.items?.length===legacyX1Items.length&&p.items.every((x,i)=>Object.keys(x).length===Object.keys(legacyX1Items[i]).length&&Object.keys(legacyX1Items[i]).every(k=>x[k]===legacyX1Items[i][k]));
  const upgradeSource=p=>isOriginalSource(p)?{...p,items:clone(enrichX1Items(x1Items)),manualGroups:x1ManualGroups,sourceSheet:'Sheet1',notes:p.notes==='依据 X1-SW 维保清单 V3.1 配置，覆盖六种周期；原清单缺失内容需补充后保存。'?seeds[0].notes:p.notes}:p;
  // 一次性迁移旧检查标准，两个业务对象保存在同一存储中，避免迁移半完成。
  const SPLIT_KEY='vehicle-daily-maintenance-split-v2';
  const normalizePlanArrangement=p=>{
    const groups=Array.isArray(p.manualGroups)?p.manualGroups.map((g,i)=>({...g,id:g.id||uid(),name:String(g.name||'未命名检查组').trim()||'未命名检查组',order:Number.isFinite(g.order)?g.order:i})):[];
    const groupIds=new Set(groups.map(g=>g.id));
    p.manualGroups=groups;
    p.items=(p.items||[]).map((x,i)=>{
      const checkStage=checkStages.some(s=>s.id===x.checkStage)?x.checkStage:'';
      const manualGroupId=checkStage==='manual'&&groupIds.has(x.manualGroupId)?x.manualGroupId:'';
      return {...x,checkStage,manualGroupId,stageOrder:Number.isFinite(x.stageOrder)?x.stageOrder:i,groupOrder:Number.isFinite(x.groupOrder)?x.groupOrder:i};
    });
    return p;
  };
  const itemKey=x=>JSON.stringify([normalizeSystem(x.system),String(x.part||'').trim(),x.partNumber||'',x.partVersion||'',String(x.name||'').trim(),x.cycle]);
  const now=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'}).slice(0,19);
  const audit=(copy,current)=>({...copy,id:copy.id||uid(),createdAt:current?.createdAt||now().slice(0,16),createdBy:current?.createdBy||actor(),updatedAt:now().slice(0,16),updatedBy:actor()});
  const actor=()=>global.Common?.getCurrentUser?.()?.name||'管理员';
  function writeState(value){localStorage.setItem(SPLIT_KEY,JSON.stringify(value));}
  function validate(plan){
    const errors=[];
    if(!plan.name?.trim())errors.push('请填写检查标准名称');
    const planModels=Array.isArray(plan.models)?plan.models:[];
    if(!planModels.length)errors.push('请至少选择一个适用车型');
    else if(planModels.some(x=>!models.includes(x)))errors.push('请选择有效的适用车型');
    if(!['all','selected'].includes(plan.scope))errors.push('请选择有效的适用项目范围');
    else if(plan.scope==='selected'&&(!Array.isArray(plan.projects)||!plan.projects.length))errors.push('请至少选择一个适用项目');
    else if(plan.scope==='selected'&&plan.projects.some(x=>!projects.includes(x)))errors.push('请选择有效的适用项目');
    if(!Array.isArray(plan.items)||!plan.items.length)errors.push('请至少添加一个检查项');
    const groupNames=new Set(),groupIds=new Set();
    (plan.manualGroups||[]).forEach(g=>{const name=String(g.name||'').trim();if(!g.id||groupIds.has(g.id))errors.push('检查组标识重复或缺失');if(!name||groupNames.has(name))errors.push('检查组名称不能为空或重复');groupIds.add(g.id);groupNames.add(name);});
    const seen=new Set();
    (plan.items||[]).forEach((x,i)=>{
      const invalid=[],systemName=normalizeSystem(x.system);
      if(!systemName)invalid.push('所属系统');else if([...systemName].length>20)invalid.push('所属系统不超过20字');
      [['part','检查部件'],['name','检查项目'],['standard','判定标准']].forEach(([key,label])=>{if(typeof x[key]!=='string'||!x[key].trim())invalid.push(label);});
      if(!cycles.some(c=>c.id===x.cycle))invalid.push('有效检查周期');
      if(!checkStages.some(s=>s.id===x.checkStage))invalid.push('有效检查环节');
      if(x.checkStage!=='manual'&&x.manualGroupId)invalid.push('人工检查组只能用于人工检查');
      if(x.checkStage==='manual'&&x.manualGroupId&&!plan.manualGroups?.some(g=>g.id===x.manualGroupId))invalid.push('有效人工检查组');
      if(invalid.length)errors.push((x.sourceNo?'清单第 '+x.sourceNo+' 项':'第 '+(i+1)+' 个检查项')+'：请补充'+invalid.join('、'));
      const key=itemKey(x);if(seen.has(key))errors.push('存在重复检查项：'+x.name);seen.add(key);
    });
    return errors;
  }
  // 检查标准占用：同一车型＋同一业务项目＋同一具体周期最多一个可用检查标准。
  const planCycleIds=plan=>[...new Set((plan.items||[]).map(x=>x.cycle))].filter(id=>cycles.some(c=>c.id===id));
  const cycleLabel=id=>cycles.find(c=>c.id===id)?.name||id;
  const sharedProjects=(a,b)=>{
    const ap=a.scope==='all'?null:(a.projects||[]);
    const bp=b.scope==='all'?null:(b.projects||[]);
    if(!ap&&!bp)return ['全部项目'];
    if(!ap)return bp;
    if(!bp)return ap;
    return ap.filter(x=>bp.includes(x));
  };
  function planConflictErrors(plan,plans=[],excludeId){
    const errors=[],ownCycles=planCycleIds(plan);
    if(!plan.models?.length||!ownCycles.length)return errors;
    plans.filter(other=>other.id!==excludeId&&other.status==='enabled').forEach(other=>{
      const sharedModels=(plan.models||[]).filter(model=>(other.models||[]).includes(model));
      if(!sharedModels.length)return;
      const projectNames=sharedProjects(plan,other);
      if(!projectNames.length)return;
      const otherCycles=planCycleIds(other),sameCycles=ownCycles.filter(id=>otherCycles.includes(id));
      if(!sameCycles.length)return;
      errors.push('与检查标准“'+other.name+'”存在占用冲突：车型 '+sharedModels.join('、')+'；项目 '+projectNames.join('、')+'；周期 '+sameCycles.map(cycleLabel).join('、'));
    });
    return errors;
  }
  function readState(){
    const saved=localStorage.getItem(SPLIT_KEY);
    if(saved!==null){const state=JSON.parse(saved);if(!Array.isArray(state.plans)||!Array.isArray(state.configs))throw new Error('维护数据格式异常，请恢复有效数据后重试');let changed=false;const renamedPlans=new Map([['麒麟清扫车日常维护计划','麒麟清扫车日常运维检查标准'],['麒麟清扫车周期维护计划','麒麟清扫车周期运维检查标准'],['中联清洗车维护计划','中联清洗车运维检查标准'],['X1-SW 全周期维护计划','X1-SW 全周期运维检查标准'],['麒麟清扫车日常运维计划','麒麟清扫车日常运维检查标准'],['麒麟清扫车周期运维计划','麒麟清扫车周期运维检查标准'],['中联清洗车运维计划','中联清洗车运维检查标准'],['X1-SW 全周期运维计划','X1-SW 全周期运维检查标准']]);state.plans.forEach(p=>{const next=renamedPlans.get(p.name);if(next){const oldName=p.name;p.name=next;state.configs.forEach(c=>{if(c.name===oldName+'任务配置')c.name=next+'任务配置';});changed=true;}});const configsByPlan=new Map(state.configs.map(c=>[c.planId,c]));state.plans=state.plans.map(p=>{const next=normalizePlanArrangement(upgradeSource(clone(p)));const hadScope=Array.isArray(next.models)||Array.isArray(next.projects)||Object.hasOwn(next,'scope');const legacyModel=next.model;if(!hadScope){const cfg=configsByPlan.get(next.id);if(cfg){next.models=clone(cfg.models||[]);next.scope=cfg.scope==='selected'?'selected':'all';next.projects=clone(cfg.projects||[]);}else{next.models=[];next.scope='selected';next.projects=[];}changed=true;}else{next.models=Array.isArray(next.models)?next.models:(legacyModel?[legacyModel]:[]);next.scope=next.scope==='selected'?'selected':'all';next.projects=Array.isArray(next.projects)?next.projects:[];}if('model' in next){delete next.model;changed=true;}if(next.sourceSheet!==p.sourceSheet)changed=true;if('version' in next||'versions' in next){delete next.version;delete next.versions;changed=true;}if(!Array.isArray(p.manualGroups)||next.items.some((x,i)=>x.checkStage!==p.items?.[i]?.checkStage||x.manualGroupId!==p.items?.[i]?.manualGroupId)){changed=true;}return next;});state.configs=state.configs.map(c=>{const next=clone(c);if('planVersion' in next||'planSnapshot' in next){delete next.planVersion;delete next.planSnapshot;changed=true;}return next;});if(changed)writeState(state);return state;}
    const raw=localStorage.getItem(KEY);
    const old=raw===null?clone(seeds):JSON.parse(raw);
    if(!Array.isArray(old))throw new Error('原检查标准数据格式异常，迁移已停止，原数据保留');
    const upgraded=old.map(p=>p.id==='plan-day'&&p.items?.length===dayItems.length&&p.items.every((x,i)=>Object.keys(dayItems[i]).every(k=>x[k]===dayItems[i][k]))?{...p,name:seeds[0].name,models:clone(seeds[0].models),items:clone(enrichX1Items(x1Items)),manualGroups:clone(x1ManualGroups),sourceFile:seeds[0].sourceFile,sourceSheet:seeds[0].sourceSheet,notes:seeds[0].notes}:p);
    const plans=upgraded.map(oldPlan=>{
      const p=normalizePlanArrangement(upgradeSource(clone(oldPlan)));
      p.models=Array.isArray(p.models)?p.models:(p.model?[p.model]:[]);
      p.scope=p.scope==='selected'?'selected':'all';
      p.projects=Array.isArray(p.projects)?p.projects:[];
      delete p.model;
      const status=validate(p).length?'draft':p.status==='disabled'?'disabled':'enabled';
      ['exempt','noWork','preTrip','effectiveAt'].forEach(k=>delete p[k]);
      p.status=status;return p;
    });
    const configs=upgraded.map((p,i)=>{
      const source=plans[i],valid=source.status!=='draft',status=valid?(p.status||'enabled'):'draft';
      return {id:'config-'+p.id,name:p.name+'任务配置',planId:p.id,models:Array.isArray(p.models)?p.models:p.model?[p.model]:[],scope:p.scope||'all',projects:p.projects||[],exempt:p.exempt||[],noWork:!!p.noWork,preTrip:!!p.preTrip,firstBase:'入项目日期',status,effectiveAt:status==='enabled'?(p.effectiveAt||(p.createdAt||now().slice(0,16))+':00'):undefined,notes:'由原检查标准迁移，保留原适用范围和执行规则。',createdAt:p.createdAt||now().slice(0,16),createdBy:p.createdBy||'管理员',updatedAt:p.updatedAt||p.createdAt||now().slice(0,16),updatedBy:p.updatedBy||p.createdBy||'管理员'};
    });
    const state={plans,configs};writeState(state);return state;
  }
  const read=()=>clone(readState().plans);
  function saveDraft(plan){
    if(!plan.name?.trim())throw new Error('保存草稿前请填写检查标准名称');
    if(plan.id)throw new Error('仅新增检查标准支持保存草稿');
    const state=readState(),p=cleanPlan(audit({...clone(plan),status:'draft'},null));
    state.plans.push(p);writeState(state);return clone(p);
  }
  function cleanPlan(p){['model','exempt','noWork','preTrip','effectiveAt','version','versions'].forEach(k=>delete p[k]);normalizePlanArrangement(p);p.models=[...new Set((Array.isArray(p.models)?p.models:[]).filter(x=>models.includes(x)))];p.scope=p.scope==='selected'?'selected':'all';p.projects=p.scope==='selected'?[...new Set((Array.isArray(p.projects)?p.projects:[]).filter(x=>projects.includes(x)))]:[];p.items=(p.items||[]).map(x=>({...x,tools:tagValues(x.tools),consumables:tagValues(x.consumables)}));return p;}
  function save(plan){
    const errors=validate(plan);
    const state=readState(),current=state.plans.find(p=>p.id===plan.id);
    const p=cleanPlan(audit({...clone(plan),status:current?.status==='disabled'?'disabled':'enabled'},current));
    if(p.status==='enabled')errors.push(...planConflictErrors(p,state.plans,p.id));
    if(errors.length)throw new Error(errors.join('；'));
    state.plans=current?state.plans.map(x=>x.id===p.id?p:x):[...state.plans,p];writeState(state);return clone(p);
  }
  function enable(id){const state=readState(),p=state.plans.find(x=>x.id===id);if(!p||p.status!=='disabled')throw new Error('请先完善并保存检查标准');const errors=validate(p);if(!errors.length)errors.push(...planConflictErrors(p,state.plans,id));if(errors.length)throw new Error(errors.join('；'));Object.assign(p,audit({...p,status:'enabled'},p));writeState(state);return clone(p);}
  function disable(id){const state=readState(),p=state.plans.find(x=>x.id===id);if(!p||p.status!=='enabled')throw new Error('检查标准状态已变更，请刷新后重试');Object.assign(p,audit({...p,status:'disabled'},p));writeState(state);return clone(p);}
  // 删除检查标准不触碰历史任务；平台存量配置软失效，站内系统配置由通知标记无效，原型用本机标记模拟。
  const DELETED_PLANS_KEY='vehicle-daily-maintenance-deleted-plans-v1';
  function deletedPlans(){try{const value=JSON.parse(localStorage.getItem(DELETED_PLANS_KEY)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}catch(e){return {};}}
  function remove(id){
    const state=readState(),plan=state.plans.find(x=>x.id===id);
    if(!plan)throw new Error('检查标准不存在或已被删除，请刷新后重试');
    let invalidated=0;
    state.configs=state.configs.map(c=>{
      if(c.planId!==id||c.status==='invalid')return c;
      invalidated+=1;
      return {...c,status:'invalid',invalidReason:'plan-deleted',invalidAt:now(),effectiveAt:undefined};
    });
    state.plans=state.plans.filter(x=>x.id!==id);
    writeState(state);
    try{const deleted=deletedPlans();deleted[id]={deletedAt:now(),planName:plan.name};localStorage.setItem(DELETED_PLANS_KEY,JSON.stringify(deleted));}catch(e){/* 本机存储不可用时仅影响汇总页失效标记 */}
    return {configs:invalidated};
  }
  // 旧配置按周期补入默认提前量，不覆盖已保存数值和任务快照。
  const configAll=()=>clone(readState().configs).filter(c=>c.status!=='invalid').map(c=>({...c,scheduleMode:'calendar',leadTimes:configLeadTimes(c)}));
  const configGet=id=>configAll().find(x=>x.id===id)||null;
  const configPlan=c=>{
    return clone(read().find(x=>x.id===c.planId)||null);
  };
  function configValidate(config,configs=configAll(),checkConflicts=config.status==='enabled',plans=read()){
    const errors=[],source=plans.find(p=>p.id===config.planId),current=configs.find(c=>c.id===config.id);
    if(!config.name?.trim())errors.push('请填写任务配置名称');
    if(!source)errors.push('请选择有效的检查标准');
    else if(validate(source).length)errors.push('所选检查标准未完善，请先补充检查标准');
    if(source&&source.status!=='enabled'&&(!current||current.planId!==config.planId))errors.push('仅可关联可用的完整检查标准');
    if(!Array.isArray(config.models)||!config.models.length)errors.push('请至少选择一个适用车型');
    else if(config.models.some(x=>!models.includes(x)))errors.push('请选择有效的适用车型');
    if(!['all','selected'].includes(config.scope))errors.push('请选择适用项目范围');
    if(config.scope==='selected'&&(!config.projects?.length||config.projects.some(x=>!projects.includes(x))))errors.push('请至少选择一个有效适用项目');
    if(!Array.isArray(config.exempt)||config.exempt.some(x=>!exemptStatuses.includes(x)))errors.push('请选择有效的豁免车辆资产状态');
    errors.push(...validateLeadTimes(config,source));
    if(checkConflicts&&source){
      const own=new Set(source.items.map(x=>x.cycle));
      configs.filter(c=>c.id!==config.id&&c.status==='enabled'&&c.models?.some(m=>config.models?.includes(m))&&(c.scope==='all'||config.scope==='all'||c.projects?.some(p=>config.projects?.includes(p)))).forEach(c=>{
        const other=plans.find(p=>p.id===c.planId),same=cycles.filter(x=>own.has(x.id)&&other?.items?.some(i=>i.cycle===x.id));
        if(same.length)errors.push('与“'+c.name+'”的'+same.map(c=>c.name).join('、')+'周期冲突，请调整车型或项目范围');
      });
    }
    return errors;
  }
  function configSave(config){
    const state=readState(),current=state.configs.find(c=>c.id===config.id);
    const status=current?.status==='enabled'?'enabled':'disabled',errors=configValidate({...config,status},state.configs,status==='enabled');
    if(errors.length)throw new Error(errors.join('；'));
    const c=audit({...clone(config),scheduleMode:'calendar',leadTimes:configLeadTimes(config),status,effectiveAt:status==='enabled'?current.effectiveAt:undefined},current);
    state.configs=current?state.configs.map(x=>x.id===c.id?c:x):[...state.configs,c];writeState(state);return clone(c);
  }
  function configDraftValidate(config,plans=read()){
    const errors=[];
    if(!config.name?.trim())errors.push('保存草稿前请填写任务配置名称');
    if(config.planId&&!plans.some(p=>p.id===config.planId))errors.push('关联检查标准不存在，请清空后保存草稿');
    if(config.models?.some(x=>!models.includes(x)))errors.push('请选择有效的适用车型');
    if(config.scope&&!['all','selected'].includes(config.scope))errors.push('请选择有效的适用项目范围');
    if(config.scope==='selected'&&config.projects?.some(x=>!projects.includes(x)))errors.push('请选择有效的适用项目');
    if(config.exempt?.some(x=>!exemptStatuses.includes(x)))errors.push('请选择有效的豁免车辆资产状态');
    errors.push(...validateLeadTimes(config,plans.find(p=>p.id===config.planId),true));
    return errors;
  }
  function configSaveDraft(config){
    const state=readState(),current=state.configs.find(x=>x.id===config.id),candidate=clone(config),errors=configDraftValidate(candidate,state.plans);
    if(errors.length)throw new Error(errors.join('；'));
    const c=audit({...candidate,scheduleMode:'calendar',leadTimes:configLeadTimes(candidate),status:'draft',effectiveAt:undefined},current);
    state.configs=current?state.configs.map(x=>x.id===c.id?c:x):[...state.configs,c];writeState(state);return clone(c);
  }
  function configEnable(id,mode='tomorrow'){
    if(!['now','tomorrow'].includes(mode))throw new Error('请选择有效的生效时间');
    const state=readState(),c=state.configs.find(x=>x.id===id);
    if(!c||c.status!=='disabled')throw new Error('请先完善并保存任务配置，再启用');
    const source=state.plans.find(p=>p.id===c.planId);if(!source||source.status!=='enabled')throw new Error('关联检查标准不可用，请先完善或恢复该检查标准');
    const errors=configValidate(c,state.configs,true);if(errors.length)throw new Error(errors.join('；'));
    const tomorrow=new Date(Date.parse(now().slice(0,10)+'T00:00:00+08:00')+86400000).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'}).slice(0,10)+' 00:00:00';
    Object.assign(c,audit({...c,scheduleMode:'calendar',leadTimes:configLeadTimes(c),status:'enabled',effectiveAt:mode==='now'?now():tomorrow},c));writeState(state);return clone(c);
  }
  function configDisable(id){const state=readState(),c=state.configs.find(x=>x.id===id);if(!c||c.status!=='enabled')throw new Error('任务配置状态已变更，请刷新后重试');Object.assign(c,audit({...c,status:'disabled',effectiveAt:undefined},c));writeState(state);return clone(c);}
  function configRemove(id){const state=readState();state.configs=state.configs.filter(x=>x.id!==id);writeState(state);}
  const TASK_CANCELLATIONS_KEY='vehicle-daily-maintenance-task-cancellations-v1';
  function taskCancellations(){
    const records=JSON.parse(localStorage.getItem(TASK_CANCELLATIONS_KEY)||'{}');
    if(!records||typeof records!=='object'||Array.isArray(records))throw new Error('任务取消记录读取失败，请刷新后重试');
    return records;
  }
  const taskRows=()=>{
    const cancelled=taskCancellations();
    return clone(tasks).map(t=>({...t,...(t.status==='待开始'&&Object.hasOwn(cancelled,t.id)?{status:'已取消',cancelledAt:cancelled[t.id]?.cancelledAt,cancelledBy:cancelled[t.id]?.cancelledBy}:{}),configId:'config-'+t.planId,configName:t.planName+'任务配置'}));
  };
  function cancelTask(id){
    const current=taskRows().find(t=>t.id===id);
    if(!current)throw new Error('未找到维护任务，请刷新后重试');
    if(current.status!=='待开始')throw new Error('仅待开始的任务支持取消，任务状态已变更，请刷新后重试');
    const records=taskCancellations();
    records[id]={cancelledAt:now(),cancelledBy:actor()};
    localStorage.setItem(TASK_CANCELLATIONS_KEY,JSON.stringify(records));
  }
  global.MaintenanceStore={cycles,checkStages,checkStageName,scheduleRules,configLeadTimes,validateLeadTimes,baseSystems,getSystems,addSystem,normalizeSystem,models,projects,exemptStatuses,uid,clone,tagValues,taskTools,taskMaterials,itemKey,now,all:read,get:id=>read().find(x=>x.id===id)||null,save,saveDraft,enable,disable,validate,planConflictErrors,planCycleIds,remove,tasks:taskRows,task:id=>taskRows().find(x=>x.id===id)||null,cancelTask,configAll,configGet,configPlan,configSave,configSaveDraft,configEnable,configDisable,configValidate,configRemove,deletedPlans};
})(window);
