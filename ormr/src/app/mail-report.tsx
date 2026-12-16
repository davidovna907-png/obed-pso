import React,{useEffect,useState} from "react";
import {contact,seal,changesForDay} from "../lib/mail-report";
import {currentKey,selectedMember,readCard} from "../lib/team-client";
import type {State} from "../lib/device";

const subject="ОРМР — дневная запись";
const pretty=(d:string)=>d.split("-").reverse().join(".");
export default function MailReport({state,dates,day}:{state:State;dates:string[];day:string}){
 const [choice,choose]=useState(""),[note,show]=useState("");
 const date=dates.includes(choice)?choice:dates.includes(day)?day:dates[dates.length-1];
 const items=changesForDay(state,date),stamp=JSON.stringify([date,items]),member=selectedMember();
 const [message,set]=useState<{stamp:string;body:string;to:string;from:string}|null>(null);
 useEffect(()=>{
  let live=true;show("");
  (async()=>{
   if(!items.length||new Set(items.map(x=>x[0])).size!==items.length)throw Error();
   const [to,from]=await contact(readCard(member),currentKey()).catch(()=>["",""]);
   const packet=await seal(member,currentKey(),date,items);
   if(live)set({stamp,to,from,body:packet+"\r\n\r\nЖурнал ОРМР. Отчёт для автоматического приёма."});
  })().catch(()=>{if(live)show("Не получилось собрать письмо. Проверьте расхождения или передайте цифры вручную.");});
  return ()=>{live=false;};
 },[stamp,member]);
 const ready=message?.stamp===stamp?message:null;
 return <section className="reconciliation mail-report" style={{padding:"10px 14px",background:"#ecf8f3",borderRadius:12,overflowWrap:"anywhere"}}>
  <strong>Передать отчёт за {pretty(date)}</strong>
  {dates.length>1&&<label style={{display:"block"}}>Выберите дату <select value={date} onChange={e=>choose(e.target.value)}>{dates.map(d=><option key={d} value={d}>{pretty(d)}</option>)}</select></label>}
  {ready&&<>
   <div style={{fontSize:14,marginTop:4}}>{ready.from?"Отправьте с адреса "+ready.from+".":"Отправьте с почты, на которую пришло приглашение."} {!ready.to&&"В поле «Кому» укажите адрес организатора из письма. "}В почте нажмите «Отправить». Для каждой даты нужно отдельное письмо.</div>
   <a style={{display:"block",textAlign:"center",padding:"12px 6px",fontWeight:700,borderRadius:10,marginTop:8,color:"white",background:"#07564b",textDecoration:"none"}}
     href={"mailto:"+ready.to+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(ready.body)}
     onClick={()=>show("Отправку подтвердите в почте. Копия останется здесь до прямой сверки с журналом.")}>Отправить отчёт по почте</a>
   <details style={{marginTop:6}}><summary>Если почта не открылась</summary>
    <p>Создайте письмо {ready.to?"на "+ready.to:"организатору"} с темой «{subject}». Вставьте в него этот зашифрованный текст.</p>
    <textarea aria-label="Зашифрованный отчёт" style={{width:"100%"}} readOnly value={ready.body} onFocus={e=>e.target.select()}/>
    <button className="access-link" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(ready.body);show("Текст скопирован. Вставьте его в письмо.");}catch{show("Выделите и скопируйте текст из поля.");}}}>Скопировать текст письма</button>
   </details>
  </>}
  {note&&<div role="status">{note}</div>}
 </section>;
}
