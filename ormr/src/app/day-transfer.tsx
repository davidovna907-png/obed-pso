import React,{useState} from "react";
import {format,parseReports,differences,type Incoming,type Values} from "../lib/transfer";
import {isWeekend} from "../lib/period";

const printDate=(day:string)=>day.split("-").reverse().join(".");

function CopyLines({text,all=false}:{text:string;all?:boolean}){
 const [message,setMessage]=useState("");
 async function copy(){
  try{await navigator.clipboard.writeText(text);setMessage("Скопировано. Передайте заведующей. Копирование не подтверждает отправку в журнал.");}
  catch{setMessage("Выделите и скопируйте текст вручную.");}
 }
 return <>
   <textarea rows={all?Math.min(6,text.split("\n").length):1} readOnly value={text} aria-label={all?"Строки за все даты":"Строка отчёта"} onFocus={e=>e.currentTarget.select()}/>
   <button type="button" onClick={copy}>{all?"Скопировать все даты":"Скопировать цифры"}</button>
   <p role="status">{message}</p>
 </>;
}

export function Outbox({lines,skipped}:{lines:string[];skipped:number}){
 if(!lines.length&&!skipped)return null;
 return <details className="transfer outbox">
   <summary>Передать все даты заведующей</summary>
   <p>Только неотправленные цифры. Прочерк оставит ячейку без изменений. Цифры останутся на телефоне.</p>
   {skipped>0&&<p role="alert">Отдельно проверьте очищенные ячейки или старые поля. Их нет в копии ({skipped}).</p>}
   {!!lines.length&&<CopyLines key={lines.join("|")} text={lines.join("\n")} all/>}
 </details>;
}
export function DayTransfer({day,values,units}:{day:string;values:Values;units?:string|null}){
 const line=format(day,values,units);
 return <details className="transfer">
    <summary>Передать цифры без синхронизации</summary>
    <p>Весь отчёт за {printDate(day)}. Передайте строку заведующей. Прочерк означает пустую ячейку.</p>
    <CopyLines key={line} text={line}/>
 </details>;
}

export function ReceiveReports({read,blocked,submit,unitsFor}:{unitsFor:(day:string)=>string|null|undefined;read:(day:string,id:string)=>number|null;blocked:string[];submit:(changes:Incoming[])=>Promise<void>}){
 const [input,setInput]=useState("");
 const [choices,setChoices]=useState<Record<string,boolean>>({});
 const [sending,setSending]=useState(false);
 const [message,setMessage]=useState("");
 const parsed=input.trim()?parseReports(input):null;
 const dates=parsed?.result?differences(parsed.result,read,parsed.units,unitsFor):[];
 const picked=dates.filter(d=>!blocked.includes(d.day)).flatMap(d=>d.changes.filter(c=>choices[c.key]??(c.before===null)));
 const hasPrior=dates.some(d=>d.changes.some(c=>c.before!==null));
 async function save(){
  if(sending||!picked.length)return;
  setSending(true);setMessage("");
  try{
    await submit(picked);
    setMessage("Сохранено на устройстве. Проверьте статус отправки вверху журнала.");
  }catch{setMessage("Не удалось сохранить. Строки оставлены для повторной проверки.");}
  finally{setSending(false);}
 }
 return <details className="transfer receive">
  <summary>Принять цифры от сотрудника</summary>
  <p>Вставьте одну или несколько строк ОРМР от одного сотрудника. Проверьте даты. Прочерки пропускаются.</p>
  <textarea aria-label="Строка отчёта" placeholder="ОРМР …" rows={2} disabled={sending} value={input} onChange={e=>{setInput(e.target.value);setChoices({});setMessage("");}}/>
  {parsed?.error&&<p role="alert">{parsed.error}</p>}
  {hasPrior&&<p className="careful">Уже заполненные ячейки защищены. Отметьте только те, где нужно заменить цифру.</p>}
  {dates.map(({day,changes})=><section key={day}>
   <strong>{printDate(day)}{isWeekend(day)?" · выходной":""}</strong>
   {blocked.includes(day)?<p>На устройстве есть неотправленные правки за эту дату. Сначала сверьте их.</p>:
     changes.length===0?<p>Нет новых цифр.</p>:
     changes.map(c=><label key={c.key}>
      <input type="checkbox" disabled={sending} checked={choices[c.key]??(c.before===null)} onChange={e=>setChoices({...choices,[c.key]:e.target.checked})}/>
      <span>{c.label}</span><b>{c.before??"пусто"} → {c.value}</b>
     </label>)}
  </section>)}
  {dates.some(d=>d.changes.length>0)&&<button type="button" className="accept" disabled={sending||!picked.length} onClick={save}>Сохранить выбранные ({picked.length})</button>}
  {input&&<button type="button" disabled={sending} onClick={()=>{setInput("");setMessage("");setChoices({});}}>Очистить поле вставки</button>}
  <p role="status">{message}</p>
 </details>;
}
