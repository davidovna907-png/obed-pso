import {changesForDay,seal} from "../lib/mail-report";
import {currentKey,selectedMember,mainBase} from "../lib/team-client";
import {connection,syncSheet} from "../lib/sheets-client";
import {useState,useEffect,useRef,useCallback} from "react";
import {draftMode,verified,personalMode,roleKey,ownerKey,deviceProfile,journalFetch,teamMode} from "../lib/team-client";
import {draftOnly,key,state,openStore,merge,type State,type Change} from "../lib/device";
import {editableMetrics as intakeMetrics,type Intake} from "../lib/google-intake";
type JournalRole="staff"|"owner";
import type {Cell} from "../lib/report";
async function api<T>(url:string,opts:RequestInit={}){
 const cancel=new AbortController(),timer=setTimeout(()=>cancel.abort(),opts.method==="POST"?14000:teamMode?6500:7000);
 try{const r=await journalFetch(url,{...opts,cache:"no-store",credentials:"same-origin",signal:cancel.signal});
 if(r.status===403&&!r.headers.get("content-type")?.includes("application/json"))throw Error("blocked");
 if(r.status===401||r.status===403||r.redirected)throw Error("auth");if(!r.ok&&r.status!==409)throw Error("network");
 return {code:r.status,body:await r.json() as T};}finally{clearTimeout(timer);}
}
export function useDevice(activeDay:string){
 const selected=useRef(activeDay);
 const [emailLogin,setEmailLogin]=useState(false);
 const [role,setRole]=useState<JournalRole|null>(null);
 const [s,set]=useState<State>({cells:{},pending:{}}),[ready,setReady]=useState(false),[info,show]=useState("Открываем архив…");
 const [sending,transmit]=useState(false);
 const [offline,setOffline]=useState(false);
 const [locked,lock]=useState(false);
 const ref=useRef<{db:IDBDatabase;owner:string}|null>(null),inFlight=useRef(false),repeat=useRef(false);
 // A sealed write contains only pending fields. A successful response is a
 // receipt, never authority to read other days or to supersede a correction.
 async function relay(db:IDBDatabase){
  if(!personalMode()||!navigator.onLine||connection())return;
  const snapshot=await state(db);
  const days=[...new Set([selected.current,...Object.values(snapshot.pending).map(p=>p.day),...Object.keys(snapshot.googlePending??{})])];
  for(const d of days){
   const items=changesForDay(snapshot,d);
   if(!items.length||new Set(items.map(x=>x[0])).size!==items.length)continue;
   const cancel=new AbortController(),timer=setTimeout(()=>cancel.abort(),4800);
   transmit(true);
   try{
    const body=await seal(selectedMember(),currentKey(),d,items);
    const r=await fetch(mainBase+"/api/inbox",{method:"POST",credentials:"omit",redirect:"error",cache:"no-store",referrerPolicy:"no-referrer",
     headers:{"content-type":"text/plain;charset=UTF-8"},body,signal:cancel.signal,keepalive:true});
    if(!r.ok||!r.headers.get("content-type")?.includes("application/json")||(await r.json()).status!=="received")return;
    const sent=new Set(items.map(item=>item[2]));
    set(await state(db,st=>{
     for(const p of Object.values(st.pending))if(p.day===d&&sent.has(p.token))p.received=true;
     for(const p of Object.values(st.googlePending?.[d]??{}))if(sent.has(p.token))p.received=true;
    }));
    show("Журнал принял отчёт. Изменения заполненных полей увидит организатор.");
   }catch{return;}finally{clearTimeout(timer);transmit(false);}
  }
 }
 // A verified device already has a profile. Save the selected day first,
 // without waiting for an archive request on a slow mobile connection.
 async function flushDay(db:IDBDatabase,owner:string,day:string){
  const snapshot=await state(db);
  if(!snapshot.loadedDays?.[day]||draftMode()){
   if(draftMode()&&changesForDay(snapshot,day).length)await relay(db);
   return;
  }
  const changes=Object.values(snapshot.pending).filter(c=>c.day===day&&!c.received&&
    c.revision===(snapshot.cells[key(c)]?.revision??0)&&
    !(snapshot.google?.[day]&&intakeMetrics.includes(c.metric)));
  if(!changes.length)return;
  transmit(true);
  try{
   const result=await api<{cells:Cell[]}>("/api/day",{method:"POST",headers:{"x-profile":owner},body:JSON.stringify({day,changes})});
   if(!Array.isArray(result.body.cells))throw Error("network");
   const next=await state(db,st=>{
    for(const cell of result.body.cells){
     const original=changes.find(c=>c.day===cell.day&&c.metric===cell.metric);
     if(!original||original.value!==cell.value||(original.units??null)!==(cell.units??null)||cell.revision!==original.revision+1)continue;
     merge(st,cell);
     const local=st.pending[key(cell)];
     if(local?.token===original.token)delete st.pending[key(cell)];
     else if(local&&local.revision===original.revision)local.revision=cell.revision;
    }
   });
   set(next);
   if(!changesForDay(next,day).length){setOffline(false);show("Сохранено в общем журнале");}
  }finally{transmit(false);}
 }
 const sync=useCallback(async function run(){
 if(inFlight.current){repeat.current=true;return;}inFlight.current=true;
 async function attach(owner:string){if(!owner)throw Error("first");if(ref.current?.owner!==owner){const db=await openStore(owner);ref.current?.db.close();ref.current={db,owner};}const a=ref.current!;draftOnly(a.db,draftMode());set(await state(a.db));setReady(true);lock(false);return a;}
 try{let owner:string;let access:JournalRole;const day=selected.current;
 const sheet=connection();
 if(!sheet&&personalMode()&&ref.current&&navigator.onLine&&ref.current.owner===deviceProfile()){
  try{await flushDay(ref.current.db,ref.current.owner,day);}
  catch(err){
   if((err as Error).message==="auth")throw err;
   // A dropped response is retried by the revision-checked single cell path.
  }
 }
 if(draftMode()&&!sheet&&!ref.current){
  await attach(deviceProfile()||"");setRole("staff");setOffline(true);
  show("Черновик на телефоне. Общие записи пока недоступны.");
 }
 if(sheet){
  const {db}=await attach(sheet.profile);
  setRole(sheet.member===2?'owner':'staff');
  try{
   const latest=await syncSheet(sheet,db,day);
   set(latest);setOffline(false);
   const n=Object.keys(latest.pending).length;
   show(n?'Есть изменения для сверки':'Сохранено в общем журнале');
   if(n>400&&Object.values(latest.pending).some(p=>p.revision===(latest.cells[key(p)]?.revision??0)))repeat.current=true;
  }catch(e){
   if((e as Error).message==='sheet-auth'){
    setRole(null);lock(true);setReady(false);ref.current?.db.close();ref.current=null;
    set({cells:{},pending:{}});show('Проверьте личную ссылку');return;
   }
   setOffline(true);set(await state(db));show('Сохранение на этом устройстве. Отправим при восстановлении связи.');
  }
  return;
 }
 try{if(!navigator.onLine)throw Error("offline");const session=(await api<{owner:string;role:JournalRole;emailLogin?:boolean}>("/api/archive?profile=1")).body;
 owner=session.owner;access=session.role;
 if(personalMode()&&(access!=="staff"||owner!==deviceProfile()))throw Error("auth");
 if(draftMode())verified();
 setEmailLogin(Boolean(session.emailLogin));if(access!=="owner"&&access!=="staff")throw Error("auth");if(!/^[a-f0-9]{64}$/.test(owner))throw Error("auth");}
 catch(e){
  if((e as Error).message==="auth"||(!teamMode&&(e as Error).message==="blocked"))throw e;
  const cachedRole=teamMode?"staff":localStorage.getItem(roleKey);
  if(cachedRole!=="staff" && cachedRole!=="owner")throw Error("first");
  await attach((teamMode?deviceProfile():localStorage.getItem(ownerKey))||"");setRole(cachedRole);setOffline(true);
  show(draftMode()?"Черновик на телефоне. Общие записи пока недоступны.":teamMode&&navigator.onLine?"Общий журнал недоступен. Сохранение на телефоне":"Без связи · изменения сохраняются на этом устройстве");
  if(ref.current)await relay(ref.current.db);return;
 }
 const {db}=await attach(owner);setOffline(false);setRole(access);localStorage.setItem(roleKey,access);localStorage.setItem(ownerKey,owner);
 const headers={"x-profile":owner,"content-type":"application/json"};const snapshot=await state(db);
 for(const [k,p] of Object.entries(snapshot.pending)){
  if(p.received)continue;
  const idx=intakeMetrics.indexOf(p.metric);
  const imported=snapshot.google?.[p.day];
  if(idx>=0 && p.shared && imported){
   if(imported.values[idx]===p.value)await state(db,st=>{if(st.pending[k]?.token===p.token)delete st.pending[k];});
   continue;
  }
  if(p.revision!==(snapshot.cells[k]?.revision??0))continue;
  const res=await api<{cell?:Cell;source?:"form"}>("/api/report",{method:"POST",headers,body:JSON.stringify(p)});
  if(res.body.source==="form"){
   const result=await api<{rows:Intake[]}>("/api/google-intake?day="+p.day,{headers});
   const row=result.body.rows.find(item=>item.day===p.day);
   if(!row)throw Error("network");
   await state(db,st=>{
    (st.google??={})[row.day]=row;
    const local=st.pending[k];if(local?.token!==p.token)return;
    if(local.value===row.values[idx])delete st.pending[k];else local.shared=true;
   });
   continue;
  }
  const cell=res.body.cell;if(!cell)throw Error("network");
  await state(db,st=>{
   merge(st,cell);
   const local=st.pending[k];
   if(res.code===409&&cell.revision===0&&local)local.revision=-1;
   if(res.code!==409 && local?.token===p.token)delete st.pending[k];
   else if(res.code!==409 && local && local.revision===p.revision)local.revision=cell.revision;
  });
 }
 const staff=access==="staff";
 let cursor="";do{const r=await api<{cells:Cell[];next:string}>(staff?"/api/archive?day="+day:"/api/archive?cursor="+encodeURIComponent(cursor),{headers});await state(db,st=>{for(const c of r.body.cells)merge(st,c);});cursor=r.body.next;}while(cursor);
 let formStatus="";
 try{
  for(const [day,pending] of Object.entries(snapshot.googlePending??{})){
   const edits=Object.entries(pending).filter(([idx,v])=>!v.received&&(v.expected===undefined || v.expected===snapshot.google?.[day]?.values[Number(idx)] || v.value===snapshot.google?.[day]?.values[Number(idx)]));
   if(!edits.length)continue;
   const changes=Object.fromEntries(edits.map(([idx,v])=>[idx,v.value]));
   const expected=Object.fromEntries(edits.map(([idx,v])=>[idx,v.expected??snapshot.google?.[day]?.values[Number(idx)]]));
   const r=await api<{row:Intake}>("/api/google-intake",{method:"PATCH",headers,body:JSON.stringify({day,changes,expected})});
   if(!r.body.row)throw Error("Google save");
   await state(db,st=>{(st.google??={})[day]=r.body.row;const a=st.googlePending?.[day];if(!a||r.code===409)return;for(const [idx,v] of edits)if(a[Number(idx)]?.token===v.token)delete a[Number(idx)];if(!Object.keys(a).length)delete st.googlePending![day];});
  }
  let after="";const google:Record<string,Intake>={};
  do{const r=await api<{rows:Intake[];next:string|null}>(staff?"/api/google-intake?day="+day:"/api/google-intake?after="+encodeURIComponent(after),{headers});for(const row of r.body.rows)google[row.day]=row;after=r.body.next??"";}while(after);
  await state(db,st=>{
   if(staff){
    if(google[day])(st.google??={})[day]=google[day];
    else if(st.google)delete st.google[day];
    // Only discard the local display copy after both reads for this date.
    // Delivered changes remain in the central journal or in owner review.
    for(const [k,p] of Object.entries(st.pending))if(p.day===day&&p.received)delete st.pending[k];
    for(const [idx,p] of Object.entries(st.googlePending?.[day]??{}))if(p.received)delete st.googlePending![day][Number(idx)];
    if(!Object.keys(st.googlePending?.[day]??{}).length&&st.googlePending)delete st.googlePending[day];
    (st.loadedDays??={})[day]=true;
   }else st.google=google;
  });
 }catch(e){
  if((e as Error).message==="auth")throw e;
  setOffline(true);
  formStatus="Связь прервана · изменения сохраняются на этом устройстве.";
 }
 const latest=await state(db);
 set(latest);
 const queued=Object.values(latest.pending).some(p=>!p.received)||Object.values(latest.googlePending??{}).some(a=>Object.values(a).some(p=>!p.received));
 show(formStatus || (queued?"Есть неотправленные изменения":staff?"Сохранено в общем журнале":"Общий архив обновлён"));
 }catch(e){const err=(e as Error).message;if(err==="auth"){localStorage.removeItem(ownerKey);localStorage.removeItem(roleKey);setRole(null);ref.current?.db.close();ref.current=null;lock(true);setReady(false);set({cells:{},pending:{}});show("Для доступа требуется вход");}
 else if(err==="blocked"){
  setOffline(true);
  show("Журнал пока не подтвердил приём.");if(ref.current)await relay(ref.current.db).catch(()=>{});
 }
 else if(err==="first"){setOffline(true);show("Для первого открытия нужен интернет");}else{setOffline(true);if(ref.current)set(await state(ref.current.db).catch(()=>({cells:{},pending:{}})));show("Не удалось обновить архив. Проверьте связь и доступность памяти устройства.");if(ref.current)await relay(ref.current.db).catch(()=>{});}}
 finally{inFlight.current=false;if(repeat.current){repeat.current=false;setTimeout(run,0);}}
 },[]);
 useEffect(()=>{selected.current=activeDay;void sync();},[activeDay,sync]);
 useEffect(()=>{const update=()=>void sync(),timer=setInterval(()=>{if(ref.current&&!document.hidden&&navigator.onLine)update();},60000);
 const resume=()=>{if(!document.hidden)update();};document.addEventListener("visibilitychange",resume);
 window.addEventListener("pageshow",update);window.addEventListener("online",update);window.addEventListener("offline",update);window.addEventListener("focus",update);
 return()=>{clearInterval(timer);document.removeEventListener("visibilitychange",resume);window.removeEventListener("pageshow",update);window.removeEventListener("online",update);window.removeEventListener("offline",update);window.removeEventListener("focus",update);};},[sync]);
 // A brief interruption during a mobile handoff should not leave an entire
 // queue waiting for the next minute tick. Only retry while the page is open.
 const unconfirmed=Object.values(s.pending).some(p=>!p.received)||Object.values(s.googlePending??{}).some(a=>Object.values(a).some(p=>!p.received));
 useEffect(()=>{
   if(!offline||!unconfirmed||!navigator.onLine||!ready)return;
   const retry=setInterval(()=>{if(!document.hidden&&navigator.onLine)void sync();},10000);
   return ()=>clearInterval(retry);
 },[offline,unconfirmed,ready,sync]);
 async function save(list:Omit<Change,"token">[],formEdits:{day:string;index:number;value:number;expected:number}[],importing=false){
  if(!ref.current||!ready)throw Error("device");
  // Save the whole form in one transaction, including extra departments outside legacy imports.
  set(await state(ref.current.db,st=>{
   if(importing){
    const days=new Set([...list,...formEdits].map(c=>c.day));
    if(Object.values(st.pending).some(c=>days.has(c.day))||[...days].some(d=>Object.keys(st.googlePending?.[d]??{}).length))
      throw Error("pending");
   }
   for(const c of list)st.pending[key(c)]={...c,baseTotal:st.pending[key(c)]?st.pending[key(c)].baseTotal:c.baseTotal,token:crypto.randomUUID()};
   for(const {day,index,value,expected} of formEdits){
    const row=((st.googlePending??={})[day]??={});
    row[index]={value,expected:row[index]?.expected??expected,token:crypto.randomUUID()};
   }
  }));
  show(navigator.onLine?"Отправка изменений…":"Сохранено на этом устройстве");void sync();
 }
 async function resolve(k:string,own:boolean){const p=s.pending[k],remote=s.cells[k];if(!p||!ref.current)return;set(await state(ref.current.db,st=>{if(st.pending[k]?.token!==p.token||st.cells[k]?.revision!==remote?.revision)return;if(own)st.pending[k]={...p,baseTotal:remote?.value??null,revision:remote?.revision??0,token:crypto.randomUUID()};else delete st.pending[k];}));void sync();}
 async function resolveGoogle(day:string,index:number,own:boolean){
  if(!ref.current)return;
  const pending=s.googlePending?.[day]?.[index],remote=s.google?.[day]?.values[index];
  if(!pending||remote===undefined)return;
  set(await state(ref.current.db,st=>{
   const queue=st.googlePending?.[day];
   if(!queue||queue[index]?.token!==pending.token||st.google?.[day]?.values[index]!==remote)return;
   if(own)queue[index]={...pending,expected:remote,token:crypto.randomUUID()};
   else delete queue[index];
   if(!Object.keys(queue).length)delete st.googlePending![day];
  }));
  void sync();
 }
 async function resolveImported(k:string,own:boolean){
  const attempt=s.pending[k],db=ref.current?.db;
  if(!db||!attempt?.shared)return;
  const index=intakeMetrics.indexOf(attempt.metric),observed=s.google?.[attempt.day]?.values[index];
  if(observed===undefined)return;
  set(await state(db,st=>{
    const pending=st.pending[k];
    if(pending?.token!==attempt.token || st.google?.[attempt.day]?.values[index]!==observed)return;
    if(own){
      if(pending.value===null)return;
      const queue=((st.googlePending??={})[attempt.day]??={});
      queue[index]={value:pending.value,expected:observed,token:crypto.randomUUID()};
    }
    delete st.pending[k];
  }));
  void sync();
 }
 const dayReady=ready && (role==="owner" || (role==="staff" && (offline || Boolean(s.loadedDays?.[activeDay]))));
 return {s,sending,ready:dayReady,role,emailLogin,info,locked,offline,sync,save,resolve,resolveGoogle,resolveImported};
}
