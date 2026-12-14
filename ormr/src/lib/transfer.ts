import {fields,combined} from "./daily-total";
import {validDate} from "./report";

export type Values=Record<string,number|null>;
const prefix="ОРМР";
const printDate=(day:string)=>day.split("-").reverse().join(".");
export function format(day:string,values:Values){
  return [prefix,printDate(day),...fields.map(f=>values[f.id]??"-")].join(" ");
}
function parse(input:string){
  const [header,date,...digits]=input.trim().split(/\s+/);
  const day=date?.split(".").reverse().join("-");
  if(header!==prefix||!validDate(day)||(digits.length!==fields.length&&digits.length!==10)||!digits.every(d=>d==="-"||/^\d{1,7}$/.test(d)))return null;
  const values:Values={};
  const legacy=["primary","discharge","icu2","septic","clean","karo","trauma","cardio","consult","consult_dynamics"];
  const keys=digits.length===10?legacy:fields.map(f=>f.id);
  const raw:Values={};
  digits.forEach((v,i)=>{if(v!=="-")raw[keys[i]]=Number(v);});
  for(const {id} of fields){
    const n=combined(id,k=>raw[k]??null);
    if(n!==null){if(n>9999999)return null;values[id]=n;}
  }
  return {day,values};
}

// Одну и ту же дату из двух телефонов сверяют по отдельности.
export function parseReports(input:string){
 const rows=input.trim().split(/\s+(?=ОРМР\s)/u);
 const result=new Map<string,Values>();
 for(const row of rows){
  const item=parse(row);
  if(!item)return {error:"Проверьте строки. Каждая начинается с ОРМР и даты."};
  if(result.has(item.day))return {error:"Дата "+printDate(item.day)+" повторяется. Вставьте отчёты сотрудников по очереди."};
  result.set(item.day,item.values);
 }
 return {result};
}
export type Incoming={day:string;metric:string;value:number};
export function differences(reports:Map<string,Values>,read:(date:string,id:string)=>number|null){
 return [...reports.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([day,row])=>{
  const changes=fields.flatMap(f=>{
    const value=row[f.id],before=read(day,f.id);
    if(value==null||value===before)return [];
    return [{day,metric:f.id,value,before,label:f.group+" · "+f.label,key:[day,f.id,before,value].join("/")}];
  });
  return {day,changes};
 });
}

import type {State} from "./device";
import {editableMetrics} from "./google-intake";
export function queuedReports(state:State){
 const rows=new Map<string,Values>();
 let skipped=0;
 function add(day:string,id:string,value:number|null){
  if(value===null||!fields.some(f=>f.id===id)){skipped++;return;}
  const row=rows.get(day)??{};
  if(id in row)skipped++;
  row[id]=value;
  rows.set(day,row);
 }
 for(const c of Object.values(state.pending))add(c.day,c.metric,c.value);
 for(const [day,cells] of Object.entries(state.googlePending??{}))
  for(const [idx,cell] of Object.entries(cells))add(day,editableMetrics[Number(idx)],cell.value);
 const lines=[...rows.keys()].sort().map(day=>format(day,rows.get(day)!));
 return {lines,skipped};
}
