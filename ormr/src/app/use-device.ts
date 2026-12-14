import {connection,syncSheet} from "../lib/sheets-client";
import {useState,useEffect,useRef,useCallback} from "react";
import {draftMode,verified,personalMode,roleKey,ownerKey,deviceProfile,journalFetch,teamMode} from "../lib/team-client";
import {draftOnly,key,state,openStore,merge,type State,type Change} from "../lib/device";
import {editableMetrics as intakeMetrics,type Intake} from "../lib/google-intake";
type JournalRole="staff"|"owner";
import type {Cell} from "../lib/report";
async function api<T>(url:string,opts:RequestInit={}){
 const cancel=new AbortController(),timer=setTimeout(()=>cancel.abort(),teamMode?14000:7000);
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
 const [offline,setOffline]=useState(false);
 const [locked,lock]=useState(false);
 const ref=useRef<{db:IDBDatabase;owner:string}|null>(null),inFlight=useRef(false),repeat=useRef(false);
 const sync=useCallback(async function run(){
 if(inFlight.current){repeat.current=true;return;}inFlight.current=true;
 async function attach(owner:string){if(!owner)throw Error("first");if(ref.current?.owner!==owner){const db=await openStore(owner);ref.current?.db.close();ref.current={db,owner};}const a=ref.current!;draftOnly(a.db,draftMode());set(await state(a.db));setReady(true);lock(false);return a;}
 try{let owner:string;let access:JournalRole;const day=selected.current;
 const sheet=connection();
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
  show(draftMode()?"Черновик на телефоне. Отправим после проверки ссылки.":teamMode&&navigator.onLine?"Общий журнал недоступен. Сохранение на телефоне":"Без связи · изменения сохраняются на этом устройстве");return;
 }
 const {db}=await attach(owner);setOffline(false);setRole(access);localStorage.setItem(roleKey,access);localStorage.setItem(ownerKey,owner);
 const headers={"x-profile":owner,"content-type":"application/json"};const snapshot=await state(db);
 for(const [k,p] of Object.entries(snapshot.pending)){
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
   const edits=Object.entries(pending).filter(([idx,v])=>v.expected===undefined || v.expected===snapshot.google?.[day]?.values[Number(idx)] || v.value===snapshot.google?.[day]?.values[Number(idx)]);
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
 const queued=Object.keys(latest.pending).length||Object.keys(latest.googlePending??{}).length;
 show(formStatus || (queued?"Есть неотправленные изменения":staff?"Сохранено в общем журнале":"Общий архив обновлён"));
 }catch(e){const err=(e as Error).message;if(err==="auth"){localStorage.removeItem(ownerKey);localStorage.removeItem(roleKey);setRole(null);ref.current?.db.close();ref.current=null;lock(true);setReady(false);set({cells:{},pending:{}});show("Для доступа требуется вход");}
 else if(err==="blocked"){
  setOffline(true);
  show("Сайт отклонил запрос. Запишите время ошибки и передайте его администратору.");
 }
 else if(err==="first"){setOffline(true);show("Для первого открытия нужен интернет");}else{setOffline(true);if(ref.current)set(await state(ref.current.db).catch(()=>({cells:{},pending:{}})));show("Не удалось обновить архив. Проверьте связь и доступность памяти устройства.");}}
 finally{inFlight.current=false;if(repeat.current){repeat.current=false;setTimeout(run,0);}}
 },[]);
 useEffect(()=>{selected.current=activeDay;void sync();},[activeDay,sync]);
 useEffect(()=>{const update=()=>void sync(),timer=setInterval(()=>{if(ref.current&&!document.hidden&&navigator.onLine)update();},60000);
 const resume=()=>{if(!document.hidden)update();};document.addEventListener("visibilitychange",resume);
 window.addEventListener("online",update);window.addEventListener("offline",update);window.addEventListener("focus",update);
 return()=>{clearInterval(timer);document.removeEventListener("visibilitychange",resume);window.removeEventListener("online",update);window.removeEventListener("offline",update);window.removeEventListener("focus",update);};},[sync]);
 // A brief interruption during a mobile handoff should not leave an entire
 // queue waiting for the next minute tick. Only retry while the page is open.
 const unconfirmed=Object.keys(s.pending).length+Object.keys(s.googlePending??{}).length;
 useEffect(()=>{
   if(!offline||!unconfirmed||!navigator.onLine||!ready)return;
   const retry=setTimeout(()=>{if(!document.hidden&&navigator.onLine)void sync();},12000);
   return ()=>clearTimeout(retry);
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
 return {s,ready:dayReady,role,emailLogin,info,locked,offline,sync,save,resolve,resolveGoogle,resolveImported};
}
