import React,{useState,useEffect} from "react";
import {createRoot} from "react-dom/client";
import Journal from "./journal";
import {today} from "../lib/report";
import {homeEntry,phoneEntry,roleKey,draftMode,direct,directBase,staffLink,personalMode,mainBase,currentKey,keyFrom,names,prepareTeam,selectedMember} from "../lib/team-client";
import {connection,readLink,connect,labels} from "../lib/sheets-client";
import OfflineStatus from "./offline-status";

const staff=staffLink(location.href);
const incoming=readLink(location.href),legacy=keyFrom(location.href);
const oldReady=!!currentKey()&&!!names[selectedMember()]&&(localStorage.getItem(roleKey)==='staff'||draftMode());
const same=incoming&&incoming.secret===connection()?.secret&&incoming.deployment===connection()?.deployment&&incoming.member===connection()?.member;
const recognized=staff&&personalMode()&&oldReady&&staff.key===currentKey()&&staff.member===selectedMember();
const active=!!connection()||oldReady;
const reopen=location.search.includes('link=1');
if(location.hash||reopen||location.pathname.endsWith('open.html')||location.pathname.endsWith('enter.html'))history.replaceState(null,"",homeEntry?"./home.html":phoneEntry?"./phone.html":"./");
const installed=matchMedia("(display-mode: standalone)").matches||(navigator as Navigator&{standalone?:boolean}).standalone;
function Start(){
 const [open,setOpen]=useState(!reopen&&(staff?!!recognized&&!connection():incoming?!!same:!!connection()||!legacy&&oldReady));
 const [invite,setInvite]=useState(staff);
 const [person,setPerson]=useState(incoming);
 const [oldKey,setKey]=useState(legacy);
 const [unreachable,setUnreachable]=useState(false);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(!!incoming&&!same&&!connection());
 async function activate(c:NonNullable<typeof incoming>){
  setBusy(true);setError('');
  try{await connect(c);setOpen(true);}
  catch(e){setError((e as Error).message==='sheet-auth'?'Эта ссылка не подходит к журналу. Проверьте личную ссылку.':'Нет подтверждения от общего журнала. Проверьте интернет и повторите. Записи на устройстве сохранены.');}
  finally{setBusy(false);}
 }
 async function login(link:NonNullable<typeof staff>,draft=false){
  setUnreachable(false);
  setBusy(true);setError("");setInvite(link);
  try{
    if(connection())throw Error("sheet");
    try{
      await prepareTeam(link.key,link.member,true,draft);
    }catch(reason){
      // Only a connection failure on a new device may start a blank draft.
      // A rejected key must never open the form or read cached records.
      if(active||draft||(reason as Error).message!=="unreachable")throw reason;
      await prepareTeam(link.key,link.member,true,true);
    }
    setOpen(true);
  }catch(e){
    const reason=(e as Error).message;
    if(reason==="existing"){setError("На устройстве уже есть записи. Откройте журнал при восстановлении связи.");return;}
    if(draft||reason==="storage"||reason==="QuotaExceededError"||reason==="SecurityError"){
      setError("Браузер не разрешил сохранить данные. Откройте ссылку из письма в обычной вкладке Safari.");return;
    }
    setUnreachable(reason!=="auth"&&reason!=="sheet");
    setError(reason==="auth"?"Ссылка недействительна. Попросите организатора прислать вашу новую ссылку.":reason==="sheet"?"Сначала выйдите из подключения к таблице.":"Нет ответа от общего журнала. Попробуйте мобильный интернет вместо Wi-Fi или откройте ссылку из письма в Safari.");
  }finally{setBusy(false);}
 }
 useEffect(()=>{if(staff&&!recognized&&!active)void login(staff);else if(incoming&&!same&&!connection())void activate(incoming);},[]);
 async function enter(i:number){
   setBusy(true);
   try{await prepareTeam(oldKey,i);setOpen(true);}
   catch{setError("Для сохранения записей разрешите хранение данных в браузере.");}
   finally{setBusy(false);}
 }
 if(open)return <Journal initialDay={today()}/>;
 return <main className="access-screen">
  <header className="access-brand"><img alt="" width="42" height="42" src="./runner-180.png?v=23"/> Журнал ОРМР</header>
  <section className="access-card">
    {invite?<><h1>{names[invite.member]}</h1>
      <p role="status">{busy?"Проверяем личную ссылку…":"Дневные записи, исправления и печать"}</p>
      {unreachable&&!busy&&<>
       {!direct&&<button className="save connect-primary" onClick={()=>window.open(directBase+"#staff="+invite.member+"."+invite.key,"_blank","noopener,noreferrer")}>Открыть напрямую</button>}
       <button className="access-link" onClick={()=>login(invite,true)}>Записать на телефоне</button>
       <p>Черновик останется в этом браузере. После сохранения журнал попробует передать отчёт автоматически.</p>
      </>}
      <button className={unreachable?"access-link":"save connect-primary"} disabled={busy} onClick={()=>login(invite)}>{busy?"Открываем…":error?"Повторить":"Открыть журнал"}</button>
      {!busy&&<button className="access-link" onClick={()=>{setInvite(null);setUnreachable(false);setError("");}}>Другая ссылка</button>}
      {!busy&&active&&<button className="access-link" onClick={()=>setOpen(true)}>Вернуться к записям</button>}
    </>:oldKey&&!connection()&&!person?<><h1>Прежний журнал</h1>
      <p>Выберите имя, чтобы открыть записи на телефоне.</p>
      <div className="choose-member">{names.map((name,i)=><button className="save" key={i} disabled={busy} onClick={()=>enter(i)}>{name}</button>)}</div>
      <button className="access-link" onClick={()=>setKey('')}>Подключить личную ссылку</button>
    </>:<>
     <h1>{person?labels[person.member]:'Общий журнал'}</h1>
     {person?<><p role="status">{busy?'Подключаем дневные записи…':person.member===2?'Дневные записи, сводки и архив':'Дневные записи, исправления и печать'}</p>
       <button className="save connect-primary" disabled={busy} onClick={()=>activate(person)}>{busy?'Подключение…':error?'Повторить':'Открыть журнал'}</button>
       {!busy&&<button className="access-link" onClick={()=>{setPerson(null);setError('');}}>Другая ссылка</button>}
     </>:<><p>{installed?"Если при запуске со значка вы видите этот экран, скопируйте личную ссылку из письма и вставьте её ниже один раз. Пароль не нужен.":phoneEntry?"В письме нажмите и удерживайте «Открыть Журнал ОРМР». Выберите «Скопировать ссылку» и вставьте её ниже. Пароль не нужен.":"Откройте свою ссылку от организатора или вставьте её ниже. В этом браузере повторный вход не понадобится."}</p>
      <form onSubmit={e=>{e.preventDefault();const v=String(new FormData(e.currentTarget).get('link')||'');const c=readLink(v);
        const item=staffLink(v);
        if(item){void login(item);}
        else if(c){setPerson(c);void activate(c);}
        else if(keyFrom(v)&&!connection()){setKey(keyFrom(v));setError('');}
        else setError("Скопируйте ссылку целиком, включая часть после знака #.");}}>
       <label htmlFor="link">Личная ссылка</label>
       <input id="link" type="password" name="link" inputMode="url" autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="none" required/>
       {navigator.clipboard?.readText&&<button type="button" className="access-link" disabled={busy} onClick={async()=>{
        try{
         const item=staffLink(await navigator.clipboard.readText());
         if(!item){setError("Скопируйте личную ссылку из письма целиком.");return;}
         await login(item);
        }catch{setError("Удерживайте палец в поле и выберите «Вставить».");}
       }}>Вставить ссылку и войти</button>}
       <button type="submit" className="save connect-primary" disabled={busy}>Подключить журнал</button>
      </form>
      {!phoneEntry&&<a className="access-link" target="_top" href={mainBase+"/signin-with-chatgpt?return_to=%2Fjournal"}>Войти как организатор</a>}</>}
     {!busy&&active&&<button className="access-link" onClick={()=>setOpen(true)}>Вернуться к записям</button>}
    </>}
    {error&&<p role="alert">{error}</p>}
  </section>
  {!invite&&<OfflineStatus ready/>}
 </main>;
}
createRoot(document.getElementById("journal")!).render(<Start/>);
