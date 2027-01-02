"use strict";
const storeKey="alt-r.track-lab.v1";
const noteKeys=["gear","reflection","improvement"];
const presets=[["Helmet","ヘルメット"],["Shoes","シューズ"],["Tyre pressure","空気圧"],["Chain tension","チェーンの張り"]];
let checklist=presets.map((_,preset)=>({preset,done:false}));
let selected="", historyRows=[], storageOK=true;
const itemName=item=>item.preset===undefined?item.name:t(...presets[item.preset]);
function node(tag,text){
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  return el;
}
function action(label,handler){
  const el=node("button",label);
  el.onclick=handler;
  return el;
}
function renderItems(){
  $("items").replaceChildren();
  checklist.forEach((item,i)=>{
    const line=node("div"), box=node("input"), name=node("input");
    box.type="checkbox";
    box.checked=item.done;
    box.setAttribute("aria-label",t("Ready ","準備済み ")+(i+1));
    box.onchange=()=>item.done=box.checked;
    name.value=itemName(item);
    name.setAttribute("aria-label",t("Item ","準備項目 ")+(i+1));
    name.oninput=()=>{
      delete item.preset;
      item.name=name.value;
    };
    line.append(box,name,action(t("Remove","削除"),()=>{checklist.splice(i,1);renderItems()}));
    $("items").append(line);
  });
}
$("add").onclick=()=>{
  checklist.push({name:"",done:false});
  renderItems();
  $("items").lastElementChild.children[1].focus();
};
$("uncheck").onclick=()=>{
  checklist.forEach(item=>item.done=false);
  renderItems();
};

function snapshot(){
  return {id:selected||Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),settings:values(),manual:Array.from(model.plan||[],(_,i)=>overrides[i]||""),
    pace,rival,laps:[...laps],notes:Object.fromEntries(noteKeys.map(k=>[k,$(k).value])),checklist:structuredClone(checklist)};
}
function validRecord(r){
  if(!r || typeof r.id!=="string" || !/^[a-zA-Z0-9-]{1,80}$/.test(r.id))return false;
  const v=r.settings;
  if(!v || !fields.every(el=>typeof v[el.id]==="string") || v.venue.length>150)return false;
  for(const el of fields.filter(el=>el.tagName==="SELECT")){
    if(![...el.options].some(opt=>opt.value===v[el.id])) return false;
  }
  if(v.event!=="500" && v.startType!==(v.event==="200"?"flying":"standing"))return false;
  if(!Array.isArray(r.manual)||!r.manual.every(x=>typeof x==="string"))return false;
  const m=calculate(v,r.manual);
  if(r.pace!==undefined&&!["manual","even","example","record"].includes(r.pace))return false;
  if(r.pace==="example"&&(v.event!=="1000"||m.track!==250||v.mode!=="time"))return false;
  if(r.pace==="record"&&(typeof r.rival!=="string"||!r.rival||r.rival.length>180||
    v.mode!=="time"||!r.manual.every(Boolean)))return false;
  if(!m.plan || r.manual.length!==m.plan.length || !Array.isArray(r.laps) ||
    (r.laps.length && r.laps.length!==m.plan.length) ||
    !r.laps.every(x=>Number.isFinite(x)&&x>0&&x<=999999))return false;
  if(!r.notes||!noteKeys.every(k=>typeof r.notes[k]==="string"))return false;
  return Array.isArray(r.checklist)&&r.checklist.every(item=>item&&typeof item.done==="boolean"&&
    (item.preset===undefined?typeof item.name==="string":Number.isInteger(item.preset)&&!!presets[item.preset]));
}
function parseBackup(raw){
  const data=JSON.parse(raw.replace(/^\uFEFF/,""));
  if(!Array.isArray(data?.records))throw Error();
  if(data.version!==1)throw Error(t("Unsupported backup version.","このバージョンのバックアップには対応していません。"));
  if(!data.records.every(validRecord)||new Set(data.records.map(r=>r.id)).size!==data.records.length)
    throw Error(t("Some rides are incomplete or duplicated.","記録に不足または重複があります。元の端末で再度バックアップを作成してください。"));
  return data.records;
}
try{
  const raw=localStorage.getItem(storeKey);
  if(raw!==null)historyRows=parseBackup(raw);
}catch{storageOK=false}
const serialize=rows=>JSON.stringify({version:1,records:rows});
function persist(rows){
  try{
    if(!storageOK)throw Error();
    localStorage.setItem(storeKey,serialize(rows));
    historyRows=rows;
    return true;
  }catch{
    alert(t("Could not save. Check browser storage.","保存できませんでした。ブラウザの保存設定や空き容量をご確認ください。"));
    return false;
  }
}
function ready(){
  $("notice").textContent="";
  if(running||!model.plan||invalidEdits()||(!finished()&&laps.length)){
    $("notice").classList.add("warning");
    $("notice").textContent=t("Finish timing and correct any invalid fields.","計測を終了し、入力エラーを修正してください。");
    return false;
  }
  return true;
}
$("save").onclick=()=>{
  if(!ready())return;
  const r=snapshot();
  if(!validRecord(r)){
    $("notice").classList.add("warning");
    $("notice").textContent=t("Not saved. Check the setup and lap times.","保存できませんでした。競技設定とラップタイムをご確認ください。");
    return;
  }
  if(selected&&!confirm(t("Update this saved record?","選択中の記録を上書きしますか？")))return;
  if(persist([r,...historyRows.filter(x=>x.id!==r.id)])){
    selected=r.id;
    renderRecords();
    $("notice").classList.remove("warning");
    $("notice").textContent=t("Saved in this browser. See Saved rides below.","保存しました。下の「保存した記録」から開けます。");
  }
};
function replaceCurrent(r){
  if(running||!confirm(t("Replace unsaved changes?","未保存の変更を破棄して切り替えますか？")))return;
  selected=r?.id||"";
  if(r){
    for(const el of fields)el.value=r.settings[el.id];
    overrides=[...r.manual];
    pace=r.pace??(overrides.some(Boolean)?"manual":"even");
    rival=pace==="record"?r.rival:"";
    laps=[...r.laps];
    checklist=structuredClone(r.checklist);
  }else{
    $("date").value=today();
    laps=[];
    checklist=checklist.filter(x=>itemName(x).trim()).map(item=>({...item,done:false}));
    if(!model.plan)resetPace();
  }
  for(const key of noteKeys)$(key).value=r?.notes[key]||"";
  prevEvent=$("event").value;
  edits=[]; stamps=[]; origin=null;
  $("notice").textContent="";
  draw();
  window.scrollTo(0,0);
}
$("newRun").onclick=()=>replaceCurrent(null);
function renderPace(){
  const v=values(), menu=$("pace");
  $("pacing").hidden=v.mode!=="time";
  if(v.mode!=="time")return;
  menu.disabled=running;
  menu.replaceChildren(new Option(t("Even pace","均等配分"),"even"));
  const course=courseOf(v);
  if(v.event==="1000"&&course?.track===250)
    menu.add(new Option(t("Standing start · sample","スタンディング配分例"),"example"));
  menu.add(new Option(t("Custom splits","手動配分"),"manual"));
  if(rival)menu.add(new Option(referenceLabel(),"record"));
  const rides=historyRows.filter(r=>{
    const s=r.settings;
    if(!r.laps.length||s.event!==v.event||s.startType!==v.startType||
      r.laps.length!==course?.lengths.length||sum(r.laps)>86400||sum(r.laps)<.01)return false;
    const past=courseOf(s);
    return past.track===course.track&&past.lengths.every((d,i)=>d===course.lengths[i])&&r.laps.every(x=>+x.toFixed(6)>0);
  }).sort((a,b)=>sum(a.laps)-sum(b.laps));
  for(const [i,r] of rides.entries()){
    const label=[i?"":t("Personal best","自己ベスト"),fixed(sum(r.laps))+" s",r.settings.date,r.settings.venue].filter(Boolean);
    menu.add(new Option(label.join(" · "),"ride:"+r.id));
  }
  menu.value=pace;
  $("paceHint").textContent=rival?t("Yellow = saved ride. Below the line means ahead.","黄色は過去の自分。線より下なら先行です。"):
    rides.length?t("Race your best or select another saved ride.","自己ベストまたは過去の記録を選べます。"):
    t("Save a finish on this course to race it next time.","同じ条件で完走記録を保存すると、次回から比較できます。");
  if(rival)$("hint").textContent=t("Target splits are locked. Choose Custom to edit a copy.","区間目標は固定です。「手動配分」でコピーを編集できます。");
}
$("pace").onchange=()=>{
  const choice=$("pace").value;
  if(choice.startsWith("ride:")){
    const r=historyRows.find(row=>row.id===choice.slice(5));
    pace="record";
    rival=[r.settings.date,r.settings.venue].filter(Boolean).join(" · ");
    overrides=r.laps.map(x=>String(+x.toFixed(6)));
    $("goal").value=String(+sum(r.laps).toFixed(6));
  }else if(choice!=="record"){
    if(choice==="even")resetPace();
    rival="";
    pace=choice;
  }
  draw();
  $("mark").focus({preventScroll:true});
};
function renderRecords(){
  renderPace();
  if(running)$("notice").textContent="";
  $("save").textContent=selected?t("Update record","上書き保存"):laps.length?t("Save ride","記録を保存"):t("Save plan","計画を保存");
  $("history").replaceChildren();
  for(const record of historyRows){
    const v=record.settings;
    const line=node("div");
    line.className="row saved";
    if(record.id===selected)line.classList.add("selected");
    line.append(node("strong",v.date+" · "+(v.venue||"—")+" · "+v.event+" m · "+(record.laps.length?fixed(sum(record.laps))+" s":t("Plan","計画"))));
    const buttons=node("div");
    buttons.className="actions";
    buttons.append(action(t("Open","開く"),()=>replaceCurrent(record)),
      action(t("Reuse list","リスト再利用"),()=>{
        if(!confirm(t("Replace the current checklist?","現在のリストを入れ替えますか？")))return;
        checklist=structuredClone(record.checklist).map(x=>({...x,done:false}));
        renderItems();
      }),
      action(t("Delete","削除"),()=>{
        if(confirm(t("Delete saved record?","保存した記録を削除しますか？"))&&persist(historyRows.filter(x=>x.id!==record.id))){
          if(record.id===selected)selected="";
          renderRecords();
        }
      }));
    line.append(buttons);
    $("history").append(line);
  }
  $("status").classList.toggle("warning",!storageOK);
  $("status").textContent=storageOK?(historyRows.length?"":t("No saved rides. Select Save ride after finishing.","まだ記録はありません。計測後に「記録を保存」を押してください。")):t("Local storage unavailable.","このブラウザの保存データを読み込めません。");
  for(const button of document.querySelectorAll("#records button"))button.disabled=running;
  $("backup").disabled=running||!historyRows.length;
}
$("backup").onclick=()=>{
  $("transferStatus").textContent="";
  const link=node("a");
  link.href=URL.createObjectURL(new Blob([serialize(historyRows)],{type:"application/json"}));
  link.download="alt-r-track-lab-"+today()+".json";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
};
$("restore").onclick=()=>$("file").click();
$("file").onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;
  e.target.value="";
  const status=$("transferStatus");
  status.classList.add("warning");
  status.textContent="";
  const wrongFile=t("Choose a TRACK LAB backup (alt-r-track-lab-….json), not a PDF.","TRACK LABで作成したバックアップ（alt-r-track-lab-….json）を選んでください。PDFは復元できません。");
  if(file.size>12000000){status.textContent=t("File exceeds 12 MB.","ファイルが12 MBを超えています。");return}
  let raw;
  try{raw=await file.text()}catch{
    status.textContent=t("Cannot read file. Download it to this device first.","ファイルを開けません。端末にダウンロードしてから選んでください。");
    return;
  }
  let list;
  try{list=parseBackup(raw)}catch(error){
    status.textContent=error instanceof SyntaxError?wrongFile:error.message||wrongFile;
    return;
  }
  if(!list.length){status.textContent=t("This backup contains no rides.","このバックアップには記録がありません。");return}
  if(running){status.textContent=t("Finish timing before restoring.","計測終了後に復元してください。");return}
  if(confirm(t("Restore "+list.length+" records? Matching records will be updated.",list.length+"件を復元しますか？同じ記録は上書きされます。"))){
    const incoming=new Set(list.map(r=>r.id));
    if(persist([...list,...historyRows.filter(r=>!incoming.has(r.id))])){
      selected="";
      renderRecords();
      status.classList.remove("warning");
      status.textContent=t("Records restored: ","復元した記録：")+list.length;
    }
  }
};
$("retry").addEventListener("click",()=>{
  if(laps.length)return;
  selected="";
  $("notice").textContent="";
  renderRecords();
});
sections.push(()=>{renderItems();renderRecords()});

function showReport(){
  const sheet=$("sheet");
  const v=values();
  const option=id=>$(id).selectedOptions[0].textContent;
  sheet.replaceChildren(node("h1","ALT-R TRACK LAB"),node("h2",v.date+" / "+(v.venue||"—")));
  sheet.append(node("p",[
    option("event"),option("startType"),(v.track==="custom"?v.custom:v.track)+" m",
    v.front+" × "+v.rear+" T",v.tyre+" m",t("Manual timing","手動計測"),
    option("mode")+" · "+v.goal+(model.bySpeed?" km/h":model.byRpm?" rpm":" s")
  ].join("  /  ")));
  const summary=$("metrics").cloneNode(true);
  summary.id="reportMetrics";
  sheet.append(summary);
  if(v.startType==="standing")sheet.append(node("p",t("Averages exclude starting acceleration.","平均値はスタート加速を含まない等速換算です。")));
  sheet.append(node("h3",$("result").textContent||t("Plan only","計画のみ")));
  const table=node("table");
  const head=table.createTHead().insertRow();
  const columns=model.best?t(["#","Split m","Total m","At target s","Split s","Total s"],["#","区間m","累積m","換算秒","実測秒","累積秒"]):
    t(["#","Split m","Total m","Plan s","Split s","Δ s","Total s","Total Δ s"],
    ["#","区間m","累積m","目標秒","実測秒","差秒","累積秒","累積差秒"]);
  for(const text of columns)head.append(node("th",text));
  const body=table.createTBody();
  const data=differences();
  model.plan.forEach(({d,at,target},i)=>{
    const row=body.insertRow(), r=data[i];
    const cells=r?[fixed(r.lap),signed(r.delta),fixed(r.total),signed(r.gap)]:["—","—","—","—"];
    const times=model.best?[cells[0],cells[2]]:cells;
    for(const value of [i+1,+d.toFixed(3),+at.toFixed(3),fixed(target),...times])row.insertCell().textContent=value;
  });
  const graph=$("chart").cloneNode(true);
  graph.id="reportChart";
  sheet.append(table);
  if(model.byRpm||model.bySpeed){
    sheet.append(node("h3",model.bySpeed?t("Calculated speed · km/h","算出速度 · km/h"):t("Calculated cadence · rpm","算出ケイデンス · rpm")));
    const rates=node("table");
    const labels=rates.createTHead().insertRow();
    for(const label of t(["#","Plan","Split","Split Δ","Avg plan","Avg","Avg Δ"],
      ["#","区間目標","区間平均","区間差","累積目標","累積平均","累積差"]))labels.append(node("th",label));
    const rows=rates.createTBody();
    model.plan.forEach((plan,i)=>{
      const row=rows.insertRow(),r=data[i];
      const rates=model.bySpeed?[model.speed,r?.speed,r?.speedDelta,model.speed,r?.avgSpeed,r?.speedGap]:
        [plan.targetRpm,r?.rpm,r?.rpmDelta,plan.avgTargetRpm,r?.avgRpm,r?.rpmGap];
      row.insertCell().textContent=i+1;
      rates.forEach((n,j)=>row.insertCell().textContent=n===undefined?"—":j===2||j===5?signed(n):fixed(n));
    });
    sheet.append(rates);
  }
  sheet.append(graph);
  sheet.append(node("h3",t("Race checklist","準備チェックリスト")));
  checklist.forEach(item=>sheet.append(node("p",(item.done?"[x] ":"[ ] ")+itemName(item))));
  for(const k of noteKeys)sheet.append(node("h3",$(k).previousElementSibling.textContent),node("p",$(k).value||"—"));
}
let previousY=0;
$("report").onclick=()=>{
  if(!ready())return;
  previousY=scrollY;
  showReport();
  document.body.classList.add("reporting");
  $("paper").hidden=false;
  window.scrollTo(0,0);
};
$("print").onclick=()=>window.print();
$("back").onclick=()=>{
  document.body.classList.remove("reporting");
  $("sheet").replaceChildren();
  $("paper").hidden=true;
  window.scrollTo(0,previousY);
};
sections.push(()=>{if(!$("paper").hidden)showReport()});
translate();
