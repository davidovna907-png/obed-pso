import React from "react";
import {blank,describe,maxUnits,nameLength,type Entry} from "../lib/units";
export function UnitsRow({suggestions,entries,change,error,locked,disabled,dirty,conflict,resolve}:{
 suggestions:string[];entries:Entry[];change:(rows:Entry[])=>void;error:string;locked:boolean;disabled:boolean;dirty:boolean;
 conflict?:{units?:string|null};resolve:(own:boolean)=>void;
}){
 const rows=entries.length?entries:[blank()];
 function update(i:number,patch:Partial<Entry>){
  change(rows.map((entry,j)=>i===j?{...entry,...patch}:entry));
 }
 const fixed=disabled||locked||!!conflict;
 const add=()=>{
  change([...rows,blank()]);
  requestAnimationFrame(()=>document.getElementById("unit-"+rows.length)?.focus());
 };
 return <>
  <tr className={"unit-heading"+(!rows.some(r=>r.name||r.amount)?" empty":"")}><th colSpan={2} scope="row">Другие отделения
   {!fixed&&rows.length<maxUnits&&rows.some(r=>r.name||r.amount)&&<button type="button" onClick={add} aria-label="Добавить ещё отделение">＋ Ещё</button>}
  </th><th scope="col">Первичные</th></tr>
  {rows.map(({name,amount},i)=><tr className={"unit-input"+(dirty?" is-dirty":"")+(!name&&!amount?" is-blank":"")} key={i}>
   <td colSpan={2}><div className={"unit-name"+(fixed?" fixed":"")}>
    {i===0&&suggestions.length>0&&<datalist id="recent-units">{suggestions.map(s=><option key={s} value={s}/>)}</datalist>}
    <input list={suggestions.length&&!fixed?"recent-units":undefined} id={"unit-"+i} type="text" aria-label={"Название отделения "+(i+1)} autoComplete="off" enterKeyHint="next"
     readOnly={locked||!!conflict} disabled={disabled} maxLength={nameLength} value={name}
     title={name||"Укажите только название отделения"} placeholder="Название отделения" aria-invalid={!!error} onChange={e=>update(i,{name:e.target.value})}
     onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();document.getElementById("amount-"+i)?.focus();}}}/>
    {!fixed&&(rows.length>1||name||amount)&&<button type="button" aria-label={"Убрать отделение "+(i+1)} onClick={()=>change(rows.filter((_,j)=>j!==i))}>×</button>}
    <span className="unit-print">{name}</span>
   </div></td>
   <td><div className="field"><input id={"amount-"+i} aria-label={"Первичные приёмы "+(i+1)} type="text" inputMode="numeric" autoComplete="off"
    disabled={disabled} readOnly={locked||!!conflict} aria-invalid={!!error} value={amount} onChange={e=>update(i,{amount:e.target.value})}
    onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();const table=e.currentTarget.closest("table")!;const inputs=Array.from(table.querySelectorAll<HTMLInputElement>("input:not([readonly]):not([disabled])"));inputs[inputs.indexOf(e.currentTarget)+1]?.focus();}}}/>
   </div></td>
  </tr>)}
  {(error||conflict)&&<tr className="unit-review"><td colSpan={3}>
   {error&&<div role="alert">{error}</div>}
   {conflict&&<div className="conflict">В общем журнале · {describe(conflict.units)}. Выберите список за этот день целиком.
    <button type="button" onClick={()=>resolve(false)}>Принять общее</button>
    <button type="button" onClick={()=>resolve(true)}>Оставить своё</button></div>}
  </td></tr>}
 </>;
}
