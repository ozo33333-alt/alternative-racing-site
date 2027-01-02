"use strict";
const $ = id => document.getElementById(id);
const fields = [...document.querySelectorAll(".fields input,.fields select")];
const languageKey = "alt-r.language";
let lang = "en";
try { if (localStorage.getItem(languageKey) === "ja") lang = "ja"; } catch {}
const t = (en, ja) => lang === "ja" ? ja : en;
const fixed = x => x.toFixed(2);
const signed = x => (x > 0.000001 ? "+" : "") + fixed(Math.abs(x)<0.000001 ? 0 : x);
const today = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset()*60000).toISOString().slice(0,10);
};
$("date").value = today();
const values = () => Object.fromEntries(fields.map(el => [el.id,el.value]));
let overrides = [], laps = [], running = false, model;
let setupDistance = Number($("event").value);
let pace = "example", rival = "";
function resetPace(){
  pace="even";
  overrides=[];
  rival="";
}
function referenceLabel(){
  if(rival)return t("Saved ride","過去の自分")+" · "+rival;
  if(pace==="example")return t("Standing start sample","スタンディング配分例");
  return pace==="manual"?t("Custom splits","手動配分"):t("Even pace","均等配分");
}
const sections = [];
function collapseLabel(){
  $("collapse").textContent=$("settings").hidden?t("Show setup","設定を開く"):t("Hide setup","設定を畳む");
  $("collapse").setAttribute("aria-expanded",String(!$("settings").hidden));
}
$("collapse").onclick=()=>{
  $("settings").hidden=!$("settings").hidden;
  collapseLabel();
};
sections.push(collapseLabel);

function positive(value, digits=6) {
  return typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value) &&
    (value.split(".")[1]||"").length <= digits && Number(value)>0 && Number(value)<=999999;
}

// The nominal 333.33 m track has exactly three laps per kilometre.
function courseOf(v){
  const distance=Number(v.event);
  const track=v.track==="333.33"?1000/3:Number(v.track==="custom"?v.custom:v.track);
  if(!Number.isFinite(track)||track<10||track>10000)return null;
  const full=Math.floor(distance/track+1e-9);
  const rest=distance-full*track;
  const lengths=Array(full).fill(track);
  if(rest>1e-6) lengths[v.partial==="first"?"unshift":"push"](rest);
  return {distance,track,lengths,rest};
}
function calculate(v, manual) {
  const errors = {};
  for (const [key,digits] of [["front",0],["rear",0],["tyre",3],["goal",6],["custom",3]]) {
    if (key==="custom" && v.track!=="custom") continue;
    if (!positive(v[key],digits)) errors[key] = digits===0 ? t("Use a positive integer.","正の整数を入力してください。") :
      t("Positive number, up to "+digits+" decimals.","0より大きい数を小数"+digits+"桁以内で入力してください。");
  }
  if (!v.date || !/^\d{4}-\d{2}-\d{2}$/.test(v.date) || !Number.isFinite(Date.parse(v.date)) ||
      new Date(v.date).toISOString().slice(0,10)!==v.date) errors.date=t("Check the date.","日付をご確認ください。");
  const course=courseOf(v);
  if(!course) errors.custom=t("Use 10–10,000 m.","10〜10000mで入力してください。");
  if (Object.keys(errors).length) return {errors};
  const {distance,track,lengths,rest}=course;
  const rollout=v.tyre*v.front/v.rear;
  const best=v.mode==="best";
  const bySpeed=best||v.mode==="speed";
  const seconds=bySpeed?3.6*distance/v.goal:v.mode==="time"?Number(v.goal):60*distance/(rollout*v.goal);
  const cadence=60*distance/(rollout*seconds);
  const speed=3.6*distance/seconds;
  if (seconds<0.01 || seconds>86400) return {errors:{goal:t("Target must give 0.01–86,400 s.","換算タイムを0.01〜86400秒にしてください。")}};
  const base={distance,track,seconds,cadence,speed,rollout,byRpm:v.mode==="cadence",bySpeed,best,average:seconds*track/distance,lengths,rest};
  // A fastest-split target is a threshold, not a whole-race pacing plan.
  if(best)manual=[];
  let left=seconds, unassigned=0;
  for(const [i,d] of lengths.entries()) {
    if(!manual[i]) unassigned+=d;
    else if(!positive(manual[i])) return {...base,problem:t("Enter positive split times.","区間目標は正の数で入力してください。")};
    else left-=Number(manual[i]);
  }
  if (unassigned ? left<=0 : Math.abs(left)>0.005)
    return {...base,problem:t("Split times must add up to the target.","区間目標の合計を目標タイムに合わせてください。")};
  let at=0, goal=0;
  const plan=lengths.map((d,i)=>{
    const target=manual[i]?Number(manual[i]):left*d/unassigned;
    at+=d;
    goal+=target;
    return {d,at,target,goal,targetRpm:60*d/(rollout*target),avgTargetRpm:60*at/(rollout*goal)};
  });
  return {...base,plan};
}

function showFieldError(el,message) {
  el.setAttribute("aria-invalid",String(!!message));
  let error=el.parentNode.querySelector(".fieldError");
  if(!error && message) {
    error=document.createElement("small");
    error.className="fieldError";
    el.after(error);
  }
  if(error) error.textContent=message||"";
}
function metrics(m) {
  if(m.best)return [[t("Target","目標"),fixed(m.speed)+" km/h"],[t("Equivalent","換算回転数"),fixed(m.cadence)+" rpm"]]
    .map(([label,value])=>'<div class="metric full"><small>'+label+'</small><strong>'+value+'</strong></div>').join("");
  return [[t("Target · s","目標 · 秒"),m.seconds],[t("Avg · km/h","平均 · km/h"),m.speed],
    [t("Avg · rpm","平均 · rpm"),m.cadence],[t("Full lap · s","1周換算 · 秒"),m.average]]
    .map(([label,n])=>'<div class="metric"><small>'+label+'</small><strong>'+(n?fixed(n):"—")+'</strong></div>').join("");
}
function splitRows() {
  return (model.lengths||[]).map((d,i)=>`
    <div class="split">
      <div><small>${t("Split","区間")} ${i+1}</small><b>${+d.toFixed(3)} m</b></div>
      <label><small>${model.best?t("At target · s","換算秒"):t("Plan · s","目標秒")}</small><input inputmode="decimal" data-plan="${i}"></label>
      <div class="actual"><small>${t("Split · s","実測秒")}</small><output>—</output></div>
      <div class="total"><small>${t("Total · s","累積秒")}</small><output>—</output></div>
      ${model.byRpm||model.bySpeed?'<div class="rpm-row"></div>':""}
    </div>`).join("");
}
function draw(rebuild=true) {
  const v=values();
  setupDistance=Number(v.event);
  // Scale a four-split example only; saved rides always retain their actual times.
  if(pace==="example")overrides=[21,15.5,16,17.5].map(s=>String(+(s*v.goal/70).toFixed(6)));
  model=calculate(v,overrides);
  $("goal").readOnly=!!rival;
  fields.forEach(el=>{
    showFieldError(el,model.errors?.[el.id]);
    el.disabled=(el.id==="startType" && v.event!=="500") ||
      ((running||laps.length>0) && ["event","startType","track","custom","partial"].includes(el.id)) ||
      (running && el.id!=="venue");
  });
  $("custom").parentElement.hidden=v.track!=="custom";
  $("partial").parentElement.hidden=!(model.rest>1e-6 && model.lengths.length>1);
  $("unit").textContent=v.mode==="time"?t("Time · s","タイム · 秒"):v.mode==="cadence"?"rpm":"km/h";
  $("metrics").innerHTML=metrics(model);
  $("hint").textContent=(v.startType==="standing"?t("Even pace excludes starting acceleration. ","等速換算には発進時の加速を含みません。"):"")+
    t("Set individual splits in seconds. Blank splits share the remaining time by distance.","区間目標は秒で入力。空欄には残り時間を距離に応じて配分します。");
  if(model.best)$("hint").textContent=t("Each split is compared with the same speed. No instantaneous peak or finish prediction.","各区間の平均速度を同じ目標と比較します。瞬間最高速・ゴール予想タイムではありません。");
  $("resetPlan").hidden=!!model.best;
  $("error").textContent=model.problem||"";
  $("resetPlan").disabled=running;
  if(rebuild) $("splits").innerHTML=splitRows();
  document.querySelectorAll("[data-plan]").forEach((el,i)=>{
    if(rebuild) el.value=model.best?fixed(model.plan[i].target):overrides[i]||"";
    el.placeholder=model.plan?fixed(model.plan[i].target):"—";
    el.disabled=running||model.best||!!rival;
    el.setAttribute("aria-label",t("Target split ","目標区間 ")+(i+1));
    el.setAttribute("aria-invalid",String(!!model.problem && !!el.value));
  });
  for(const update of sections) update();
}
$("splits").addEventListener("input",e=>{
  if(e.target.dataset.plan===undefined)return;
  pace="manual";
  overrides[Number(e.target.dataset.plan)]=e.target.value;
  draw(false);
});
$("resetPlan").onclick=()=>{resetPace();draw()};
fields.forEach(el=>el.addEventListener("input",()=>{
  if(el.id==="event"){
    $("startType").value=el.value==="200"?"flying":"standing";
    const goal=$("goal");
    if($("mode").value==="time" && positive(goal.value)){
      goal.value=String(+(Number(goal.value)*Number(el.value)/setupDistance).toFixed(6));
    }
  }
  if(["event","track","custom","partial","startType"].includes(el.id) ||
    (el.id==="mode" && (rival||pace==="example"))) resetPace();
  if(el.id==="event" && el.value==="1000" && $("mode").value==="time" &&
    courseOf(values())?.track===250)pace="example";
  if(el.id==="mode" && model.seconds) {
    const key={time:"seconds",cadence:"cadence",speed:"speed",best:"speed"}[el.value];
    $("goal").value=String(+model[key].toFixed(6));
  }
  draw();
}));
function translate(){
  document.documentElement.lang=lang;
  document.querySelectorAll("[data-ja]").forEach(el=>{
    if(!el.dataset.en)el.dataset.en=el.textContent;
    el.textContent=t(el.dataset.en,el.dataset.ja);
  });
  for(const l of ["en","ja"]) $(l).setAttribute("aria-pressed",String(lang===l));
  draw();
}
for(const l of ["en","ja"]) $(l).onclick=()=>{
  lang=l;
  try { localStorage.setItem(languageKey,l); } catch {}
  translate();
};
$("timing").innerHTML=`
  <div class="row"><strong id="state"></strong><small data-ja="手動計測">Manual timing</small></div>
  <div id="clock">0:00.00</div>
  <div id="result" aria-live="polite"></div>
  <button id="mark"></button>
  <div class="actions">
    <button id="undo" data-ja="一つ戻す">Undo</button>
    <button id="stop" data-ja="中止">Abort</button>
    <button id="retry" data-ja="再計測">Reset run</button>
    <span id="keyboard" data-ja="Enter で計測">Enter to time</span>
  </div>`;
let origin=null, stamps=[], frame, lock, lastTap=-Infinity, edits=[];
const sum = list=>list.reduce((a,b)=>a+b,0);
const clock = seconds=>{
  const ticks=Math.round(seconds*100);
  return Math.floor(ticks/6000)+":"+fixed(ticks%6000/100).padStart(5,"0");
};
const finished=()=>!!model.plan && laps.length===model.plan.length && !running;
const elapsed=()=>running?(performance.now()-origin)/1000:sum(laps);
const invalidEdits=()=>edits.some(s=>!positive(s));
async function keepAwake(){
  if(!running || document.hidden || !navigator.wakeLock || lock && !lock.released)return;
  try{
    const next=await navigator.wakeLock.request("screen");
    if(running) lock=next;
    else await next.release();
  } catch {}
}
document.addEventListener("visibilitychange",keepAwake);
function guard(e){e.preventDefault();e.returnValue=""}
function setRunning(value){
  running=value;
  cancelAnimationFrame(frame);
  if(value){
    window.addEventListener("beforeunload",guard);
    keepAwake();
    tick();
  } else {
    window.removeEventListener("beforeunload",guard);
    lock?.release().catch(()=>{});
    lock=null;
  }
}
function tick(){
  $("clock").textContent=clock(elapsed());
  if(running) frame=requestAnimationFrame(tick);
}
function mark(){
  if(!model.plan || finished() || (laps.length&&!running))return;
  const now=performance.now();
  if(!running){
    origin=now;
    stamps=[now];
    setRunning(true);
  }else{
    if(now-stamps.at(-1)<150)return;
    laps.push((now-stamps.at(-1))/1000);
    stamps.push(now);
    if(laps.length===model.plan.length)setRunning(false);
  }
  draw();
}
$("mark").onclick=e=>{
  const now=performance.now();
  if(e.detail && now-lastTap<260)return;
  lastTap=now;
  mark();
};
document.addEventListener("keydown",e=>{
  if(e.key!=="Enter" || e.isComposing || e.altKey || e.ctrlKey || e.metaKey)return;
  if(e.target.closest("textarea,select,button:not(#mark),a,dialog") || document.body.classList.contains("reporting"))return;
  if(e.target.matches("input")){
    if(e.target.closest("#records"))return;
    e.preventDefault();
    if(!e.repeat && !$("mark").disabled){
      $("mark").focus();
      mark();
    }
    return;
  }
  e.preventDefault();
  if(!e.repeat)mark();
});
function resetRun(){
  setRunning(false);
  origin=null; stamps=[]; laps=[]; edits=[]; lastTap=-Infinity;
  draw();
}
$("undo").onclick=()=>{
  if(!laps.length || !origin)return;
  stamps.pop();
  laps=stamps.slice(1).map((s,i)=>(s-stamps[i])/1000);
  edits=[];
  if(!running)setRunning(true);
  draw();
  $("mark").focus({preventScroll:true});
};
$("stop").onclick=()=>{
  if(confirm(t("Abort and discard this run?","計測を中止し、今回のタイムを破棄しますか？")))resetRun();
};
$("retry").onclick=()=>{
  if(!laps.length || confirm(t("Clear times and keep this setup?","設定を残し、計測タイムをクリアしますか？"))){
    resetRun();
    $("mark").focus({preventScroll:true});
  }
};
function differences(){
  let total=0;
  return laps.map((lap,i)=>{
    total+=lap;
    const {target,goal,at,d,targetRpm,avgTargetRpm}=model.plan[i];
    // Use distance and elapsed time, not a sum or simple mean of split rates.
    const rpm=60*d/(model.rollout*lap);
    const avgRpm=60*at/(model.rollout*total);
    const speed=3.6*d/lap, avgSpeed=3.6*at/total;
    return {lap,total,at,d,target,goal,delta:lap-target,gap:total-goal,
      speed,avgSpeed,speedDelta:speed-model.speed,speedGap:avgSpeed-model.speed,
      rpm,avgRpm,rpmDelta:rpm-targetRpm,rpmGap:avgRpm-avgTargetRpm};
  });
}
function diffText(n){
  return '<small class="'+(n>0.000001?"bad":n< -0.000001?"good":"")+'">'+signed(n)+'</small>';
}
function speedSummary(data){
  const top=data.reduce((a,b)=>a.speed>=b.speed?a:b);
  const avg=data.at(-1);
  const delta=model.best?top.speedDelta:avg.speedGap;
  const range=(+((top.at-top.d).toFixed(3)))+"–"+(+top.at.toFixed(3))+" m";
  return t("Avg ","平均 ")+fixed(avg.avgSpeed)+" km/h · "+t("Fastest split ","最速区間平均 ")+fixed(top.speed)+" km/h ("+range+")"+
    " · "+(model.best?t("Best Δ ","最速区間差 "):t("Avg Δ ","平均速度差 "))+signed(delta)+" km/h";
}
function results(){
  const ok=model.plan&&!invalidEdits();
  const data=ok?differences():[];
  const end=data.at(-1);
  $("result").innerHTML=end?(finished()?t("Final","最終"):t("Elapsed","経過"))+" · "+fixed(end.total)+" s　"+t("Total Δ","累積差")+" "+signed(end.gap)+" s":"";
  if(end && model.byRpm) $("result").textContent=t("Avg ","平均 ")+fixed(end.avgRpm)+" rpm　"+t("Δ ","目標差 ")+signed(end.rpmGap)+" rpm";
  if(end && model.bySpeed)$("result").textContent=speedSummary(data);
  if(end && rival){
    const ahead=end.gap<0;
    const status=Math.abs(end.gap)<.005?t("Level","同タイム"):
      fixed(Math.abs(end.gap))+t(ahead?" s ahead":" s behind",ahead?"秒先行":"秒遅れ");
    $("result").textContent=fixed(end.total)+" s · "+t("vs saved ride: ","過去の自分より ")+status;
  }
  $("clock").textContent=invalidEdits()?"—":clock(elapsed());
  document.querySelectorAll(".split").forEach((row,i)=>{
    const r=data[i];
    const actual=row.querySelector(".actual"), total=row.querySelector(".total");
    if(finished() && !actual.querySelector("input")){
      actual.innerHTML='<small>'+t("Split · s","実測秒")+'</small><input inputmode="decimal" data-lap="'+i+'"><output></output>';
      const input=actual.querySelector("input");
      input.value=edits[i]??fixed(laps[i]);
      if(edits[i]!==undefined&&!positive(edits[i]))showFieldError(input,t("Positive seconds","正の秒数"));
      input.setAttribute("aria-label",t("Measured split ","実測区間 ")+(i+1));
    }
    const out=actual.querySelector("output");
    const rate=model.byRpm||model.bySpeed;
    out.innerHTML=r?(finished()?"":fixed(r.lap))+(rate?"":diffText(r.delta)):"—";
    total.querySelector("output").innerHTML=r?fixed(r.total)+(rate?"":diffText(r.gap)):"—";
    if(rate){
      const plan=model.plan?.[i];
      const labels=t(["Plan","Split","Split Δ","Avg","Avg Δ"],["区間目標","区間平均","区間差","累積平均","累積差"]);
      if(model.bySpeed)labels[0]=t("Target","目標");
      const rates=model.bySpeed?[model.speed,r?.speed,r?.speedDelta,r?.avgSpeed,r?.speedGap]:[plan?.targetRpm,r?.rpm,r?.rpmDelta,r?.avgRpm,r?.rpmGap];
      row.querySelector(".rpm-row").innerHTML='<small>'+t("Calculated · ","算出値 · ")+(model.bySpeed?"km/h":"rpm")+'</small>'+rates.map((n,j)=>{
        const delta=j===2||j===4;
        return '<div><small>'+labels[j]+'</small><b class="'+(delta&&Math.abs(n)>=.005?(n>0?"good":"bad"):"")+'">'+
          (n===undefined?"—":delta?signed(n):fixed(n))+'</b></div>';
      }).join("");
    }
    row.classList.toggle("next",running&&i===laps.length);
  });
  plot(data);
}
$("splits").addEventListener("input",e=>{
  const input=e.target,i=input.dataset.lap;
  if(i===undefined)return;
  edits[i]=input.value;
  const valid=positive(input.value);
  showFieldError(input,valid?"":t("Positive seconds","正の秒数"));
  if(valid){
    laps[i]=Number(input.value);
    origin=null;
    $("undo").disabled=true;
  }
  results();
});
function timing(){
  $("timing").classList.toggle("speed-mode",!!model.bySpeed);
  const next=model.plan?.[laps.length];
  $("state").textContent=running?t("Timing","計測中"):finished()?t("Finished","計測終了"):t("Ready","計測待機");
  $("mark").disabled=!next || (!running && laps.length>0);
  $("mark").textContent=(running?(laps.length+1===model.plan.length?t("Finish","フィニッシュ"):t("Split ","区間 ")+(laps.length+1)):finished()?t("Finished","計測終了"):t("Start","スタート"))+
    (next?"  ·  "+(+(running?next.at:model.distance).toFixed(3))+" m":"");
  $("undo").disabled=!origin||!laps.length;
  $("stop").disabled=!running;
  $("retry").disabled=running||!laps.length;
  results();
}
sections.push(timing);
function plot(data){
  const chart=$("chart");
  const preview=$("planChart");
  preview.replaceChildren();
  if(!model.plan){chart.replaceChildren();return}
  const width=chart.clientWidth<540?330:680;
  const rate=model.byRpm||model.bySpeed;
  const unit=model.bySpeed?"km/h":model.byRpm?"rpm":"s";
  const heading=model.best?t("Split speed gap · km/h","区間速度差 · km/h"):
    model.bySpeed?t("Cumulative avg speed gap · km/h","累積平均速度差 · km/h"):
    model.byRpm?t("Cumulative avg cadence gap · rpm","累積平均ケイデンス差 · rpm"):t("Cumulative gap","累積タイム差");
  const legend=rate?t("+ Above target / − Below target","＋ 目標超過 ／ − 目標未満"):t("+ Behind / − Ahead","＋ 遅れ ／ − 先行");
  const points=data.map(r=>[r.at,model.best?r.speedDelta:model.bySpeed?r.speedGap:model.byRpm?r.rpmGap:r.gap]);
  const high=Math.max(1,...points.map(([,g])=>Math.ceil(Math.abs(g)*10)/10));
  const left=Math.max(48,8*signed(high).length+6);
  const x=d=>left+(width-left-31)*d/model.distance;
  const y=gap=>106-77*gap/high;
  let svg='<svg role="img" aria-label="'+heading+'" viewBox="0 0 '+width+' 246">';
  for(const value of [high,0,-high]){
    svg+='<line x1="'+left+'" x2="'+(width-16)+'" y1="'+y(value)+'" y2="'+y(value)+'" stroke="'+(value?"#555":"#ffdb43")+'"/>';
    svg+='<text text-anchor="end" x="'+(left-5)+'" y="'+(y(value)+4)+'">'+(value?signed(value):"0 "+unit)+'</text>';
  }
  let prev=-100;
  for(const d of [0,...model.plan.map(r=>r.at)]){
    const end=d>=model.distance-0.001;
    if(!end&&(x(d)-prev<47||x(model.distance)-x(d)<48))continue;
    prev=x(d);
    svg+='<text text-anchor="middle" x="'+x(d)+'" y="221">'+(+d.toFixed(2))+'m</text>';
  }
  if(data.length){
    const line=rate?points:[[0,0],...points];
    svg+='<polyline stroke="currentColor" stroke-width="2" fill="none" points="'+line.map(([d,g])=>x(d)+","+y(g)).join(" ")+'"/>';
    for(const [d,g] of points){
      const color=Math.abs(g)<.005?"#ffdb43":(rate?g<0:g>0)?"#ff6678":"#7edcbf";
      svg+='<circle cx="'+x(d)+'" cy="'+y(g)+'" r="4" fill="'+color+'"><title>'+fixed(d)+' m: '+signed(g)+' '+unit+'</title></circle>';
    }
  }
  chart.innerHTML='<div class="row"><h2>'+heading+'</h2><small>'+legend+'</small></div>'+svg+'</svg>';
  if(!rate){
    const caption=document.createElement("small");
    caption.className="reference";
    caption.textContent="0 s  ━  "+referenceLabel()+" · "+fixed(model.seconds)+" s";
    chart.firstElementChild.after(caption);
    if(!running && !laps.length && model.plan.length>1){
      drawPlanProfile(preview,width);
    }
  }
}
// Compare the plan to even pace separately from the rider's measured gap.
function drawPlanProfile(container,width){
  const points=model.plan.map(({at,goal})=>[at,goal-model.seconds*at/model.distance]);
  const peak=Math.max(...points.map(([,gap])=>Math.abs(gap)));
  if(peak<0.005)return;
  const heading=t("Target splits vs even pace","目標配分と均等配分の差");
  const left=Math.max(48,8*signed(peak).length+10);
  const x=d=>left+(width-left-32)*d/model.distance;
  const y=gap=>80-48*gap/peak;
  let svg='<svg role="img" aria-label="'+heading+'" viewBox="0 0 '+width+' 180" style="display:block;width:100%;fill:currentColor;font:12px Arial,sans-serif">';
  svg+='<path d="M'+left+' 80H'+(width-16)+'" stroke="#888" stroke-dasharray="4 4"/>';
  svg+='<text x="'+(left-6)+'" y="84" text-anchor="end">0 s</text>';
  svg+='<polyline fill="none" stroke="#ffdb43" stroke-width="2" points="'+[[0,0],...points].map(([d,g])=>x(d)+","+y(g)).join(" ")+'"/>';
  let prev=-Infinity;
  for(const [d,g] of points){
    const px=x(d),py=y(g);
    svg+='<circle cx="'+px+'" cy="'+py+'" r="4" fill="#ffdb43"/>';
    if(d<model.distance-0.001 && (px-prev<60 || x(model.distance)-px<60))continue;
    prev=px;
    svg+='<text text-anchor="middle" x="'+px+'" y="'+(py+(g<0?20:-12))+'">'+signed(g)+' s</text>';
    svg+='<text text-anchor="middle" x="'+px+'" y="170">'+(+d.toFixed(2))+'m</text>';
  }
  container.innerHTML='<h2>'+heading+'</h2><small>'+t("Cumulative seconds · dashed line = even pace","累積秒差 · 破線は均等配分")+'</small>'+svg+'</svg>';
}
window.addEventListener("resize",()=>plot(model.plan&&!invalidEdits()?differences():[]));
translate();
