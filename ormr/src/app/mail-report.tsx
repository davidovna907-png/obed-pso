import React,{useEffect,useState} from "react";
import qrcode from "qrcode-generator";
import {seal,changesForDay} from "../lib/mail-report";
import {currentKey,selectedMember,mainBase} from "../lib/team-client";
import type {State} from "../lib/device";

const pretty=(d:string)=>d.split("-").reverse().join(".");
export default function ReportLink({sending,state,dates,day,retry}:{sending:boolean;state:State;dates:string[];day:string;retry:()=>void}){
 const [choice,choose]=useState(""),[note,show]=useState(""),[code,display]=useState("");
 const date=dates.includes(choice)?choice:dates.includes(day)?day:dates[dates.length-1];
 const items=changesForDay(state,date),stamp=JSON.stringify([date,items]),member=selectedMember();
 const [message,set]=useState<{stamp:string;link:string}|null>(null);
 useEffect(()=>{
  let live=true;show("");display("");
  (async()=>{
   if(!items.length||new Set(items.map(x=>x[0])).size!==items.length)throw Error();
   const packet=await seal(member,currentKey(),date,items);
   if(live)set({stamp,link:mainBase+"/journal#report="+packet});
  })().catch(()=>{if(live)show("Проверьте расхождения и повторите сохранение.");});
  return ()=>{live=false;};
 },[stamp,member]);
 const link=message?.stamp===stamp?message.link:"";
 async function copy(){
  try{await navigator.clipboard.writeText(link);show("Ссылка скопирована. Передайте её только организатору.");}
  catch{show("Нажмите на поле со ссылкой и выберите «Скопировать».");}
 }
 async function share(){
  if(!navigator.share){await copy();return;}
  try{await navigator.share({title:"Журнал ОРМР",url:link});show("Отчёт попадёт в журнал, когда организатор откроет ссылку.");}
  catch(e){if((e as Error).name!=="AbortError")await copy();}
 }
 function toggle(){
  if(code){display("");return;}
  try{
   const qr=qrcode(0,"M");qr.addData(link,"Byte");qr.make();display(qr.createDataURL(5,20));
  }catch{show("Используйте кнопку передачи ссылки.");}
 }
 return <section className="reconciliation mail-report send-day">
  <strong>На телефоне · {pretty(date)}</strong>
  {dates.length>1&&<label> Дата <select value={date} onChange={e=>choose(e.target.value)}>{dates.map(d=><option key={d} value={d}>{pretty(d)}</option>)}</select></label>}
  <p>Журнал пока не подтвердил приём. Можно повторить сохранение или передать организатору защищённую ссылку.</p>
  <button type="button" className="save" disabled={sending} onClick={retry}>{sending?"Отправляем в журнал…":"Сохранить в журнал ещё раз"}</button>
  {link&&<>
   <div className="send-actions">
    <button type="button" onClick={share}>Передать ссылку</button>
    <button type="button" onClick={toggle} aria-expanded={!!code}>{code?"Скрыть QR":"QR-код"}</button>
   </div>
   {code&&<><p>Организатор может открыть отчёт камерой своего телефона.</p><img className="report-qr" src={code} alt="QR-код отчёта для организатора"/></>}
   <details><summary>Скопировать ссылку на отчёт</summary>
    <input aria-label="Ссылка на отчёт" readOnly value={link} onFocus={e=>e.target.select()}/>
    <button className="access-link" type="button" onClick={copy}>Скопировать</button>
   </details>
   <small>После открытия ссылки организатор увидит цифры в журнале. Повторная передача не дублирует запись.</small>
  </>}
  {note&&<div role="status">{note}</div>}
 </section>;
}
