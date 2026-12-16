import {connection,disconnect,labels} from "../lib/sheets-client";
"use client";
import React,{useEffect,useState} from "react";
import {useReportFit} from "./report-fit";
import {UnitsRow} from "./units-row";
import {entriesOf,unpack,unitKey,unitMetric,validateEntries,type Entry} from "../lib/units";
import {friday,shift,validDate,weekSum,today} from "../lib/report";
import {editableMetrics as intakeMetrics} from "../lib/google-intake";
import ReportLink from "./mail-report";
import {names,teamMode,selectedMember,draftMode,personalMode,leaveTeam,clearTeam} from "../lib/team-client";
import {DayTransfer,Outbox,ReceiveReports} from "./day-transfer";
import {queuedReports,type Incoming} from "../lib/transfer";
import {dayHint,isWeekend,needsCompletion} from "../lib/period";
import {useDevice} from "./use-device";
import {visible} from "../lib/device";
import {StaffAccess} from "./staff-access";
import History from "./history";
import {startOf,periodDays,tabs,titles,move,type Mode} from "../lib/period";
import {PrintPanel} from "./print-report";
import OfflineStatus from "./offline-status";
import {dailyReport,combined,fields,summary} from "../lib/daily-total";
import {ImagePanel,picture,type ImageReport} from "./report-picture";
type Draft={entries?:Entry[];units?:string|null;day:string;metric:string;text:string;revision:number;source:"journal"|"form";initial?:number|null};
type Drafts=Record<string,Draft>;
const key=(day:string,metric:string)=>day+"/"+metric;
const pretty=(day:string,options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat("ru-RU",{timeZone:"UTC",...options}).format(new Date(day+"T12:00:00Z"));
const full=(day:string)=>pretty(day,{day:"numeric",month:"long",year:"numeric"}).replace(/\s+г\.$/,"");
const short=(day:string)=>pretty(day,{day:"2-digit",month:"2-digit"});
function Icon({name}:{name:"book"|"day"|"week"|"left"|"right"|"save"|"print"|"edit"|"image"}){
 const paths={edit:"M15 5l4 4M4 20l5-1L21 7l-4-4L5 15z",image:"M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6M15 8h1",book:"M3 4h7l2 2 2-2h7v14h-7l-2 2-2-2H3z M12 6v14",day:"M3 7h18v14H3z M7 3v6 M17 3v6 M3 11h18 M7 15h3",week:"M3 7h18v14H3z M7 3v6 M17 3v6 M3 11h18 M9 11v10 M15 11v10",left:"m14 5-7 7 7 7",right:"m10 5 7 7-7 7",save:"m4 12 5 5L20 6",print:"M7 8V3h10v5 M7 17H3V9h18v8h-4 M7 14h10v7H7z"};
 return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
export default function Journal({initialDay}:{initialDay:string}){
 const [mode,setMode]=useState<Mode>("day"),[day,setDay]=useState(initialDay);
 const [printReport,setPrintReport]=useState<ImageReport|null>(null);
 const device=useDevice(day);
 const ownerView=device.role==="owner";
 const sheet=connection();
 const weekly=mode==="week",daily=mode==="day";
 const start=startOf(mode,day),days=periodDays(mode,start),end=days[days.length-1];
 const period=daily?full(day):weekly?short(start)+" – "+full(end):mode==="month"?pretty(start,{month:"long",year:"numeric"}):mode==="half"?(start.slice(5,7)==="01"?"I":"II")+" полугодие "+start.slice(0,4):start.slice(0,4)+" год";
 const cells=visible(device.s),ready=device.ready?start:"";
 const [archive,setArchive]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[drafts,setDrafts]=useState<Drafts>({});
 const [savedOnce,markSaved]=useState(false);
 const [editing,setEditing]=useState(false),[image,setImage]=useState<File|null>(null);
 const count=Object.keys(drafts).length;
 const [manual,setManual]=useState(false);
 const google=device.s.google??{};
 const usingGoogle=(d:string)=>Boolean(google[d])&&!(daily&&day===d&&manual);
 const fromForm=(d:string,id:string)=>usingGoogle(d)&&intakeMetrics.includes(id);
 const googleDay=daily&&Boolean(google[day]);
 const showingGoogle=googleDay&&!manual;

 const googlePending=device.s.googlePending??{};
 const pendingEdits=Object.values(googlePending).reduce((n,row)=>n+Object.values(row).filter(p=>!p.received).length,0);
 const receivedDay=Object.values(device.s.pending).some(p=>p.received&&p.day===day)||Object.values(googlePending[day]??{}).some(p=>p.received);
 const pendingDays=Array.from(new Set([...Object.values(device.s.pending).filter(p=>!p.received).map(item=>item.day),...Object.keys(googlePending).filter(date=>Object.values(googlePending[date]).some(p=>!p.received))])).sort();
 const needsReview=(date:string)=>Object.entries(device.s.pending).some(([k,p])=>p.day===date&&(p.shared&&google[date]||p.revision!==(device.s.cells[k]?.revision??0)))
   || Object.entries(googlePending[date]??{}).some(([idx,p])=>p.expected!==undefined&&p.expected!==google[date]?.values[Number(idx)]&&p.value!==google[date]?.values[Number(idx)]);
 const gval=(d:string,id:string)=>{const i=intakeMetrics.indexOf(id);return i<0?null:googlePending[d]?.[i]?.value??google[d]?.values[i]??null;};
 function savedValue(d:string,id:string){
  if(fromForm(d,id))return gval(d,id);
  return combined(id,m=>cells[key(d,m)]?.value??null,m=>Boolean(cells[key(d,m)]));
 }
 function value(d:string,id:string):number|null{
  const draft=drafts[key(d,id)];
  if(draft)return draft.text!==""&&/^\d{1,7}$/.test(draft.text)?Number(draft.text):null;
  return savedValue(d,id);
 }
 const uk=key(day,unitMetric),ud=drafts[uk],uc=cells[uk],up=device.s.pending[uk],ur=device.s.cells[uk];
 const [showUnitError,warnUnits]=useState(false);
 const extraEntries=ud?.entries??entriesOf(uc?.units);
 const suggestedNames=new Map<string,string>();
 for(const cell of Object.values(cells)){
  if(cell.metric===unitMetric&&cell.units&&cell.day!==day){
   for(const [label] of unpack(cell.units))suggestedNames.set(unitKey(label),label);
  }
 }
 for(const entry of extraEntries)suggestedNames.delete(unitKey(entry.name));
 const extra=validateEntries(extraEntries);
 const unitConflict=ud&&ud.revision!==(uc?.revision??0)?uc:up&&up.revision!==(ur?.revision??0)?ur:undefined;
 function changeUnits(entries:Entry[]){
   const parsed=validateEntries(entries);
   setStatus("");warnUnits(false);
   setDrafts(old=>{
    const next={...old};
    if(!parsed.error&&parsed.packed===(uc?.units??null)&&(entries.length<=entriesOf(uc?.units).length||!parsed.packed))delete next[uk];
    else next[uk]={day,metric:unitMetric,source:"journal",text:parsed.value?.toString()??"",entries,units:parsed.packed,
      revision:old[uk]?.revision??uc?.revision??0,initial:old[uk]?.initial??uc?.value??null};
    return next;
   });
 }
 function resolveUnits(own:boolean){
   if(!ud){void device.resolve(uk,own);return;}
   setDrafts(old=>{const next={...old};if(own)next[uk]={...ud,revision:uc?.revision??0};else delete next[uk];return next;});
 }
 const byDay = new Map(days.map(date => [date, dailyReport(id => value(date, id),()=>true)]));
 // Rows in reports are grouped by the same department across all dates.
 const unitsByName=new Map<string,string>();
 for(const date of days){
   const packed=drafts[key(date,unitMetric)]?.entries?drafts[key(date,unitMetric)].units:cells[key(date,unitMetric)]?.units;
   for(const [name,n] of unpack(packed)){
    const id="unit/"+unitKey(name);
    if(!unitsByName.has(id))unitsByName.set(id,name);
    byDay.get(date)!.values[id]=n;
   }
 }
 const extraFields=Array.from(unitsByName,([id,label])=>({id,group:"Другие отделения",label}));
 const displayFields=[...fields.slice(0,6),...extraFields,...fields.slice(6)];
 const recordedDays = days.filter(date => byDay.get(date)!.entered);
 const partialDays = recordedDays.filter(date => needsCompletion(date,byDay.get(date)!));
 function reportValue(date: string, id: string) {
   return byDay.get(date)?.values[id] ?? null;
 }
 function periodValue(id: string) {
   return weekSum(days.map(date => reportValue(date, id)));
 }
 const note = "ОРИТ-2 «Другие» — вне ПСО. Консультации считаются отдельно.";
 const guidance=daily?dayHint(day):"Пустые выходные не считаются пропусками. Итоги учитывают цифры по датам записей.";
 const currentDay=today();
 const lastWeek=shift(friday(currentDay),-7);
 const missingDates=days.filter(date=>date<=currentDay&&!isWeekend(date)&&!byDay.get(date)?.entered);
 const legacyTotal=cells[key(day,"total")]?.value;
 const reportTotal=periodValue("total");
 const reviewLegacy=ownerView&&daily&&!manual&&legacyTotal!=null&&legacyTotal!==reportTotal;
 const sourceNote=manual?"Архивная ручная запись. В сводке учтена форма.":"";
 const pendingNote=days.some(needsReview)?"Нужна сверка изменений.":days.some(d=>pendingDays.includes(d))?"Есть неотправленные изменения.":"";

 const coverage = daily
   ? byDay.get(day)!.entered && partialDays.length ? "Заполнены не все отделения." : ""
   : "Дней с записями: " + recordedDays.length + (missingDates.length ? ". Будни без записей на сегодня: " + missingDates.length : "")
       + (partialDays.length ? ". С неполными данными по отделениям: " + partialDays.length : "") + ".";
 function snapshot():ImageReport{
  return {title:titles[mode],period,columns:weekly?[...days.map(short),"Итого"]:[daily?"Количество":"Итого"],
   rows:[...summary.map(row=>({...row,group:""})),...displayFields].map(m=>({label:(m.group?m.group+" · ":"")+m.label,
    values:[...(weekly?days.map(d=>reportValue(d,m.id)):[]),periodValue(m.id)].map(v=>v==null?"—":String(v))})),
   note:[sourceNote,note,guidance,coverage,pendingNote].filter(Boolean).join(" "),filename:"ОРМР_"+mode+"_"+start+".png"};
 }
 async function showPicture(report=snapshot()){try{setImage(await picture(report));}catch{setStatus("Картинку создать не удалось. Нажмите «Картинка отчёта» ещё раз.");}}

 useEffect(()=>{if(!count)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[count]);
 function navigate(fn:()=>void){if(busy)return;if(count&&!window.confirm("Перейти без сохранения введённых цифр?"))return;setDrafts({});markSaved(false);setStatus("");setEditing(false);setManual(false);setImage(null);fn();}
 function edit(d:string,m:string,text:string){const k=key(d,m),c=cells[k],original=savedValue(d,m);setStatus("");setDrafts(old=>{const next={...old};if(text===(original?.toString()??""))delete next[k];else next[k]={day:d,metric:m,text,revision:old[k]?.revision??c?.revision??0,source:old[k]?.source??(fromForm(d,m)?"form":"journal"),initial:old[k]?old[k].initial:original};return next;});}
 const valid=(text:string)=>text===""||/^\d{1,7}$/.test(text);
 async function save(){
  if(!count||busy)return;
  if(ud&&extra.error){warnUnits(true);requestAnimationFrame(()=>document.querySelector(".unit-review")?.scrollIntoView({block:"center"}));return;}
  if(unitConflict&&ud){setStatus("Сверьте другие отделения с общей записью.");return;}
  const entries=Object.values(drafts);
  if(entries.some(v=>!valid(v.text)||v.source==="form"&&v.text==="")){setStatus(showingGoogle?"Заполните исправляемые ячейки. Если пациентов не было, введите 0.":"Проверьте выделенные ячейки.");return;}
  if(entries.some(entry=>entry.source!==(fromForm(entry.day,entry.metric)?"form":"journal"))){setStatus("За эту дату поступил отчёт. Откройте дату заново и сверьте цифры перед сохранением.");return;}
  setBusy(true);
  try{
   const local=entries.filter(d=>d.source==="journal").map(d=>({
     day:d.day,metric:d.metric,units:d.units,revision:d.revision,baseTotal:d.initial??null,shared:!manual&&intakeMetrics.includes(d.metric),
     value:d.text===""?null:Number(d.text)
   }));
   const formEdits=entries.filter(d=>d.source==="form").map(d=>({
     day:d.day,index:intakeMetrics.indexOf(d.metric),value:Number(d.text),expected:d.initial!
   }));
   await device.save(local,formEdits);markSaved(true);
   setDrafts({});setStatus("");setEditing(false);
  }catch{setStatus("Не удалось сохранить. Введённые числа остались в форме.");}finally{setBusy(false);}
 }
 async function receive(changes:Incoming[]){
   if(!ownerView||busy||count||manual||!device.ready||changes.some(c=>pendingDays.includes(c.day)))throw Error("review");
   setBusy(true);
   try{
    const local=changes.filter(c=>!fromForm(c.day,c.metric)).map(c=>({...c,
      revision:cells[key(c.day,c.metric)]?.revision??0,shared:intakeMetrics.includes(c.metric),
      baseTotal:savedValue(c.day,c.metric)
    }));
    const edits=changes.filter(c=>fromForm(c.day,c.metric)).map(c=>({
     day:c.day,index:intakeMetrics.indexOf(c.metric),value:c.value,expected:gval(c.day,c.metric)!
    }));
    await device.save(local,edits,true);
    setStatus("");
   }finally{setBusy(false);}
 }
 function field(d:string,m:string,label:string){
   const g=fromForm(d,m),k=key(d,m),c=cells[k],dr=drafts[k],saved=savedValue(d,m);
   const value=dr?dr.text:saved?.toString()??"",conf=!g&&!!dr&&dr.revision!==(c?.revision??0);
   const index=intakeMetrics.indexOf(m),gp=googlePending[d]?.[index],gr=google[d]?.values[index];
   const importedEdit=g && device.s.pending[k]?.shared ? device.s.pending[k] : undefined;
   const googleConflict=g&&gp?.expected!==undefined && gp.expected!==gr && gp.value!==gr;
   const pending=device.s.pending[k],remote=device.s.cells[k],conflict=!g&&pending&&pending.revision!==(remote?.revision??0);
   return <div className={dr?"field changed":partialDays.includes(d)&&byDay.get(d)?.missing.some(item=>item.id===m)?"field missing":"field"}><input type="text" inputMode="numeric" autoComplete="off" aria-label={label} value={value} readOnly={Boolean(importedEdit||googleConflict||conflict)||(!editing&&(g||saved!=null&&!dr))} disabled={ready!==start||busy} aria-invalid={!valid(value)||conf||g&&value===""} onChange={e=>edit(d,m,e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){
       e.preventDefault();
       const inputs=Array.from(e.currentTarget.closest("table")!.querySelectorAll<HTMLInputElement>("input:not([readonly]):not([disabled])"));
       const next=inputs[inputs.indexOf(e.currentTarget)+1];
       if(next){next.focus();next.select();}else{void save();}
     }}}/>
     {(!valid(value))&&<small>Введите целое число от 0 до 9 999 999.</small>}
     {importedEdit && <div className="conflict">На устройстве: {importedEdit.value??"пусто"}. В общем отчёте: {gr}.
        <button type="button" onClick={()=>device.resolveImported(k,false)}>Принять общее</button>
        {importedEdit.value!==null && <button type="button" onClick={()=>device.resolveImported(k,true)}>Оставить своё</button>}
     </div>}
     {googleConflict&&!dr&&<div className="conflict">У коллеги: {gr}<button onClick={()=>device.resolveGoogle(d,index,false)}>Принять общее</button><button onClick={()=>device.resolveGoogle(d,index,true)}>Оставить своё</button></div>}
     {conflict&&!dr&&<div className="conflict">В общем журнале: {remote?.value??"пусто"} <button onClick={()=>device.resolve(k,false)}>Принять общее</button><button onClick={()=>device.resolve(k,true)}>Оставить своё</button></div>}{conf&&<div className="conflict">У коллеги: {c?.value??"пусто"}<button type="button" onClick={()=>edit(d,m,c?.value?.toString()??"")}>Принять</button><button type="button" onClick={()=>setDrafts(old=>({...old,[k]:{...old[k],revision:c?.revision??0}}))}>Оставить своё</button></div>}
   </div>;
 }
 function flip(kind:Mode){
  if(kind!==mode||archive)navigate(()=>{setMode(kind);setArchive(false);});
 }
 const menu=React.useRef<HTMLDialogElement>(null);
 const layout=useReportFit(!!device.role&&!archive);
 if(!device.role){
   if(device.locked&&teamMode)return <main className="access-screen"><h1>Журнал ОРМР</h1><p>Проверьте личную ссылку. Записи на телефоне сохранены.</p><button className="access-link" onClick={sheet?disconnect:clearTeam}>Ввести ссылку</button></main>;
   if(device.locked)return <StaffAccess/>;
   if(teamMode || device.offline || !navigator.onLine)return <main className="access-screen"><h1>Журнал ОРМР</h1><p role="status">{device.info==="Открываем архив…"?"Открываем журнал на устройстве…":device.info}</p></main>;
   return <main className="access-screen"><h1>Журнал ОРМР</h1><p role="status">{device.info}</p><a href="/signin-with-chatgpt?return_to=%2Fjournal">Войти через ChatGPT</a></main>;
 }
 const waiting=Object.values(device.s.pending).filter(p=>!p.received).length+pendingEdits;
 const reportDate=shift(start,7);
 function goToDate(date:string){
   navigate(()=>{setArchive(false);setMode("day");setDay(date);});
 }
 function zeroMissing(){
   for(const section of byDay.get(day)!.missing){
     const k=key(day,section.id);
     if(!drafts[k]&&!device.s.pending[k])edit(day,section.id,"0");
   }
 }
 const canFill=byDay.get(day)?.missing.some(section=>!drafts[key(day,section.id)]&&!device.s.pending[key(day,section.id)]);

 const periodTabs=<div className="page-head"><div className="switch" aria-label="Вид отчёта">{(Object.keys(tabs) as Mode[]).map(k=><button key={k} aria-pressed={mode===k&&!archive} onClick={()=>{menu.current?.close();flip(k);}}><span className="full-tab">{tabs[k]}</span><span className="brief-tab">{{day:"День",week:"Неделя",month:"Месяц",half:"6 мес.",year:"Год"}[k]}</span></button>)}<button aria-pressed={archive} onClick={()=>{menu.current?.close();navigate(()=>setArchive(true));}}>Архив</button></div></div>;
 const roleLabel=ownerView?"Организатор":teamMode?(sheet?labels[sheet.member]:names[selectedMember()]):"Сотрудник";
 const unsent=waiting>0||device.offline&&!receivedDay;
 const syncLabel=device.sending?"Передача…":receivedDay&&!waiting?"Отчёт принят":pendingDays.some(needsReview)?"Нужна сверка":
   waiting?(device.offline?"Не передано":"В очереди · "+waiting):device.offline?"На устройстве":
   count?"Есть правки":!device.ready?"Загрузка…":"В сети";
 return <div ref={layout} className={"logbook"+(daily&&!archive?" day-view":"")+(ownerView?" owner-view":"")}><header className="brand">
 <div className="shell brand-inner">
   <img className="mark" alt="" src={(teamMode?"./":"/")+"runner-180.png?v=23"}/><b>ОРМР</b>
   <span className="division">Отделение ранней медицинской реабилитации</span>
   <span className="user-role">{roleLabel}</span>
   <button type="button" className={"connection"+(unsent?" warning":"")} onClick={()=>unsent?menu.current?.showModal():void device.sync()}
     aria-label={syncLabel+(unsent?" · Открыть подробности":" · Обновить")}><span aria-hidden="true">{unsent?"!":"↻"}</span><span className="sync-label" aria-live="polite">{syncLabel}</span></button>
   <button type="button" className="open-menu" aria-haspopup="dialog" onClick={()=>menu.current?.showModal()}>
     <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 5h18M3 12h18M3 19h18"/></svg>Меню
   </button>
 </div></header>
 <main className="shell journal-screen">
 {ownerView&&periodTabs}
 <dialog className="log-panel" ref={menu} aria-label="Меню журнала">
   <div className="panel-head"><strong>Журнал ОРМР</strong><button type="button" onClick={()=>menu.current?.close()}>Закрыть</button></div>
   {ownerView&&<div className="period-menu">{periodTabs}</div>}
   {device.role==="staff"?<div className="staff-bar"><strong>{teamMode?(sheet?labels[sheet.member]:names[selectedMember()])+(receivedDay?" · Отчёт принят":draftMode()?" · Черновик":" · Общий отчёт"):"Общие дневные записи"}</strong><button type="button" className="access-link" disabled={busy||count>0||(!!sheet||personalMode())&&waiting>0} onClick={async()=>{
   if(teamMode){if(sheet)disconnect();else if(personalMode())clearTeam();else location.assign("./?link=1");return;}
   try{
     const r=await fetch("/api/staff-login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"logout"})});
     if(!r.ok)throw Error();
     localStorage.removeItem("ormr-role");localStorage.removeItem("ormr-owner");
     location.replace(device.emailLogin?"/journal":"/signout-with-chatgpt?return_to=%2Fjournal");
   }catch{setStatus("Для выхода подключитесь к интернету и повторите.");}
 }}>{teamMode&&!sheet&&!personalMode()?"Подключить":"Выйти"}</button></div>:null}
 <div className={"availability"+(waiting?" is-waiting":"")} role="status">
   <span className="sync-info"><button className="sync-button" type="button" onClick={()=>void device.sync()} aria-label="Синхронизировать сейчас" title="Синхронизировать сейчас">↻</button>
     {device.sending?"Передаём отчёт в журнал…":waiting?<span><b>Ждут сверки с журналом · {waiting}</b><br/>{pendingDays.some(needsReview)?"Проверьте расхождения по датам.":device.offline?"Сохранено на телефоне. Ждём ответа журнала.":"Ожидаем подтверждения журнала."}</span>:count?"Есть несохранённые правки":receivedDay?"Журнал принял отчёт. Исправления проверит организатор.":device.info}
   </span>
   <div hidden={!!waiting}><OfflineStatus ready={device.ready}/></div>
 </div>
 {teamMode&&personalMode()&&!sheet&&(draftMode()||device.offline)&&!waiting&&!receivedDay&&<div className="coverage-hint" role="status">
   Введите цифры и нажмите «Сохранить». Журнал попробует передать отчёт автоматически.
 </div>}
 {teamMode&&personalMode()&&!sheet&&device.offline&&waiting>0&&ready===start&&!count&&!busy&&
   <ReportLink sending={device.sending} retry={()=>void device.sync()} key={day} dates={pendingDays} state={device.s} day={day}/>}
 {teamMode&&!personalMode()&&waiting>0&&(!sheet||device.offline)&&ready===start&&!count&&!busy&&<Outbox {...queuedReports(device.s)}/>}
 {pendingDays.length>0 && <details className="reconciliation pending-dates" open={pendingDays.some(needsReview)||undefined}><summary>{pendingDays.some(needsReview)?"Есть цифры для сверки":"Даты с сохранёнными изменениями"}</summary><div className="day-checks">{pendingDays.map(date=><button type="button" key={date} onClick={()=>{menu.current?.close();goToDate(date);}}>{full(date)} <small>{needsReview(date)?"Сверить цифры":"Ожидает отправки"}</small></button>)}</div></details>}
 {device.locked&&<a href="/signin-with-chatgpt?return_to=%2F" target="_top">Войти в журнал</a>}
 {ownerView&&sheet&&<div className="staff-bar"><strong>Организатор</strong><button className="access-link" disabled={busy||!!count||waiting>0} onClick={disconnect}>Выйти</button></div>}
 {daily&&ready===start&&!count&&!editing&&!manual&&
   (ownerView?<ReceiveReports unitsFor={d=>cells[key(d,unitMetric)]?.units} read={savedValue} blocked={pendingDays} submit={receive}/>:
    teamMode&&!personalMode()&&(device.offline||pendingDays.includes(day))&&byDay.get(day)!.entered&&<DayTransfer key={day} day={day} values={byDay.get(day)!.values} units={uc?.units}/>)}
   {personalMode()&&<p className="instructions">Вход со значка · до первой записи проверьте, что вверху есть отметка «В сети». Если приложение попросит войти, вставьте в него свою личную ссылку из письма.</p>}
   <p className="instructions">{note} {guidance}</p>
 </dialog>
 {ownerView&&archive?<History s={device.s} open={(d,k)=>navigate(()=>{setArchive(false);setMode(k);setDay(d);})}/>:<section className="paper report-card"><div className="paper-head"><div><div className="eyebrow">{titles[mode]}</div><h2><span className="period-title">{period}</span><span className="brief-date">{daily?day.split("-").reverse().join("."):weekly?short(start)+" – "+short(end)+"."+end.slice(0,4):period}</span></h2>
 {weekly&&<p>Сдача {short(reportDate)}</p>}</div>
 <div className="date-actions">
 {weekly&&start!==lastWeek&&<button type="button" className="date-shortcut" onClick={()=>navigate(()=>setDay(lastWeek))}>К сдаче {short(shift(lastWeek,7))}</button>}
 {daily&&day!==currentDay&&<button type="button" className="date-shortcut" onClick={()=>goToDate(currentDay)}>Сегодня</button>}
 <div className="nav"><button aria-label="Предыдущий период" onClick={()=>navigate(()=>setDay(move(mode,day,-1)))}><Icon name="left"/></button>
 <label className="date-picker" title="Выбрать дату"><Icon name="day"/><input aria-label={weekly?"Дата сдачи отчёта":"Дата отчёта"} type="date" value={weekly?reportDate:day} onChange={e=>{const d=e.target.value;if(validDate(d))navigate(()=>setDay(weekly?shift(friday(d),-7):d));}}/></label>
 <button aria-label="Следующий период" onClick={()=>navigate(()=>setDay(move(mode,day,1)))}><Icon name="right"/></button></div></div></div>
 {!personalMode() && device.offline && daily && (device.role==="staff"||sheet) && !device.s.loadedDays?.[day] && <p className="coverage-hint">Эта дата ещё не загружалась. Можно внести цифры сейчас. При подключении журнал сверит их с общей записью.</p>}
 {ownerView&&googleDay&&<div className="availability source-choice"><span>{showingGoogle?"Учтена форма с правками.":sourceNote}</span><button type="button" onClick={()=>navigate(()=>setManual(showingGoogle))}>{showingGoogle?"Ручная запись":"Вернуться к сводке"}</button></div>}
 {reviewLegacy&&<div className="legacy-note">В старом поле «Всего» указано {legacyTotal}. По первичным МДРК сейчас {reportTotal??"нет данных"}. В сводке учтены только строки отделений.</div>}
 <div className="journal-totals" aria-label="Итоги отчёта">{summary.map(m=><div key={m.id}><span className="total-title">{m.label}</span><span className="brief-total">Всего</span><output key={String(reportTotal)} aria-live="polite" aria-label={m.label}>{ready===start?periodValue(m.id)??"—":"…"}</output></div>)}</div>
 <table className={weekly?"weekly":"daily"}><colgroup><col className="groupcol"/><col className="labelcol"/>{weekly?days.map(d=><col key={d} className="daycol"/>):null}<col className="numcol"/></colgroup>
 <thead><tr><th colSpan={2} scope="col">Отделение / показатель</th>{weekly&&days.map(d=><th key={d} className="daycol" scope="col">{pretty(d,{weekday:"short"})}<br/>{short(d)}</th>)}<th scope="col">{daily?<><span className="regular-label">Количество</span><span className="short-label">Кол-во</span></>:"Итого"}</th></tr></thead>
 <tbody>{(daily?fields:displayFields).map((m,i,rows)=>{const groupFirst=rows[i-1]?.group!==m.group;const v=periodValue(m.id);return <React.Fragment key={m.id}>
 {daily&&m.id==="consult"&&!sheet&&<UnitsRow suggestions={[...suggestedNames.values()]} entries={extraEntries} change={changeUnits} dirty={!!ud} error={showUnitError&&ud?extra.error:""}
    disabled={ready!==start||busy} locked={!editing&&uc?.value!=null&&!ud}
    conflict={unitConflict} resolve={resolveUnits}/>}
 <tr className={m.id==="consult"?"consult-start":undefined}>
 {groupFirst&&<th rowSpan={rows.filter(row=>row.group===m.group).length} className="group" scope="rowgroup">{m.group}</th>}<th scope="row" colSpan={m.group?1:2} className={m.group?"sub":""}>{m.label}</th>
 {weekly&&days.map(d=><td key={d} className="daycol dayval">{reportValue(d,m.id)??"—"}</td>)}
 <td>{daily?field(day,m.id,(m.group+" "+m.label).trim()): <span className="sum">{ready===start?v??"—":"…"}</span>}</td></tr></React.Fragment>;})}</tbody></table>
 <div className="caption">{note}{guidance&&<strong className="calendar-help">{guidance}</strong>}</div>
 {ready===start && daily && partialDays.length>0 && <div className="coverage-hint">
   <span>Пусто · {byDay.get(day)!.missing.length}</span>
   {canFill&&!showingGoogle&&<button type="button" onClick={zeroMissing} disabled={busy}>Заполнить нулями</button>}
 </div>}
 {ready===start && !daily && <details className="reconciliation" key={mode+start}>
   <summary>Сверка по дням <span className="check-count">{recordedDays.length} из {days.length}</span></summary>
   <p className="check-full">{coverage}</p>
   <div className="day-checks">
     {missingDates.length>0 && <details className="missing-dates">
       <summary>Будни без записей · {missingDates.length}</summary>
       <div>{missingDates.map(date=><button key={date} type="button" onClick={()=>goToDate(date)}>{short(date)}</button>)}</div>
     </details>}
     {recordedDays.length===0 && <p>В этом периоде пока нет записей.</p>}
     {recordedDays.map(date=>{
       const entry=byDay.get(date)!;
       return <button key={date} onClick={()=>navigate(()=>{setMode("day");setDay(date);})}>
         <span>{short(date)} <small>{google[date]?"Форма Юлии":"Журнал"}{partialDays.includes(date)?" · пусто в "+entry.missing.length+" отд.":""}</small></span>
         <strong>{entry.values.total??"—"}</strong>
       </button>;
     })}
   </div>
 </details>}
 <footer className={count||editing?"is-editing":""}><div aria-live="polite" className="state">{status||(count?"Изменено ячеек · "+count:ready!==start?"Загрузка записей…":teamMode&&(savedOnce||waiting||receivedDay)?(waiting?(pendingDays.some(needsReview)?"Сверьте отличающиеся цифры":device.sending?"Отправляем в журнал…":device.offline?"Только на телефоне":"Отправляем в журнал…"):receivedDay?"Журнал принял отчёт":device.offline?"Проверьте связь":device.info):"")}{teamMode&&personalMode()&&!count&&!editing&&!busy&&waiting>0&&device.offline&&<button className="cancel-edit" type="button" onClick={()=>menu.current?.showModal()}>Как передать</button>}{(count>0||editing)&&<button className="cancel-edit" type="button" disabled={busy} onClick={()=>{setDrafts({});setEditing(false);setStatus("");}}>Отменить</button>}</div><button className="print action-print" onClick={()=>setPrintReport(snapshot())} disabled={!device.ready||busy||count>0}><Icon name="print"/>Печать</button><button className="print action-edit" disabled={busy||!device.ready||editing||!daily} onClick={()=>{setEditing(true);setStatus("Можно исправлять цифры");}}><Icon name="edit"/><span className="regular-label">{editing?"Редактирование":"Редактировать"}</span><span className="short-label">{editing?"Правка":"Изменить"}</span></button><button className="print action-picture" disabled={busy||!!count||!device.ready} onClick={()=>showPicture()} aria-label="Картинка отчёта"><Icon name="image"/><span className="regular-label">Картинка</span><span className="short-label">Фото</span></button><button className="save" disabled={!count||busy||ready!==start} onClick={save}><Icon name="save"/>{busy?"Сохранение…":"Сохранить"}</button></footer></section>}
 {printReport&&<PrintPanel report={printReport} close={()=>setPrintReport(null)}/>}
 {image&&<ImagePanel file={image} onClose={()=>setImage(null)}/>}
 </main></div>;
}
