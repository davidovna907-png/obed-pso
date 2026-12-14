import React,{useState,useEffect} from "react";
import {createRoot} from "react-dom/client";
import Journal from "./journal";
import {today} from "../lib/report";
import {currentKey,keyFrom,names,prepareTeam,selectedMember} from "../lib/team-client";
import {connection,readLink,connect,labels} from "../lib/sheets-client";
import OfflineStatus from "./offline-status";

const incoming=readLink(location.href),legacy=keyFrom(location.href);
const oldReady=!!currentKey()&&!!names[selectedMember()]&&localStorage.getItem('ormr-role')==='staff';
const same=incoming&&incoming.secret===connection()?.secret&&incoming.deployment===connection()?.deployment&&incoming.member===connection()?.member;
const active=!!connection()||oldReady;
const reopen=location.search.includes('link=1');
if(location.hash||reopen||location.pathname.endsWith('open.html'))history.replaceState(null,"","./");
function Start(){
 const [open,setOpen]=useState(!reopen&&(incoming?!!same:!!connection()||!legacy&&oldReady));
 const [person,setPerson]=useState(incoming);
 const [oldKey,setKey]=useState(legacy);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(!!incoming&&!same&&!connection());
 async function activate(c:NonNullable<typeof incoming>){
  setBusy(true);setError('');
  try{await connect(c);setOpen(true);}
  catch(e){setError((e as Error).message==='sheet-auth'?'Эта ссылка не подходит к журналу. Проверьте личную ссылку.':'Нет подтверждения от общего журнала. Проверьте интернет и повторите. Записи на устройстве сохранены.');}
  finally{setBusy(false);}
 }
 useEffect(()=>{if(incoming&&!same&&!connection())void activate(incoming);},[]);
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
    {oldKey&&!connection()&&!person?<><h1>Прежний журнал</h1>
      <p>Выберите имя, чтобы открыть записи на телефоне.</p>
      <div className="choose-member">{names.map((name,i)=><button className="save" key={i} disabled={busy} onClick={()=>enter(i)}>{name}</button>)}</div>
      <button className="access-link" onClick={()=>setKey('')}>Подключить личную ссылку</button>
    </>:<>
     <h1>{person?labels[person.member]:'Общий журнал'}</h1>
     {person?<><p role="status">{busy?'Подключаем дневные записи…':person.member===2?'Дневные записи, сводки и архив':'Дневные записи, исправления и печать'}</p>
       <button className="save connect-primary" disabled={busy} onClick={()=>activate(person)}>{busy?'Подключение…':error?'Повторить':'Открыть журнал'}</button>
       {!busy&&<button className="access-link" onClick={()=>{setPerson(null);setError('');}}>Другая ссылка</button>}
     </>:<><p>Откройте личную ссылку от организатора. Если журнал уже установлен, вставьте ссылку сюда один раз.</p>
      <form onSubmit={e=>{e.preventDefault();const v=String(new FormData(e.currentTarget).get('link')||'');const c=readLink(v);
        if(c){setPerson(c);void activate(c);}
        else if(keyFrom(v)&&!connection()){setKey(keyFrom(v));setError('');}
        else setError("Скопируйте ссылку целиком, включая часть после знака #.");}}>
       <label htmlFor="link">Личная ссылка</label>
       <input id="link" type="text" name="link" inputMode="url" autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="none" required/>
       <button type="submit" className="save connect-primary" disabled={busy}>Подключить журнал</button>
      </form></>}
     {!busy&&active&&<button className="access-link" onClick={()=>setOpen(true)}>Вернуться к записям</button>}
    </>}
    {error&&<p role="alert">{error}</p>}
  </section>
  <OfflineStatus ready/>
 </main>;
}
createRoot(document.getElementById("journal")!).render(<Start/>);
