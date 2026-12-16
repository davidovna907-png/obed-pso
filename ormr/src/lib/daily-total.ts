import {unitMetric} from "./units";
import {weekSum} from "./report";

// Historical component counts are kept intact. A saved pair (even a cleared cell)
// supersedes the components for that date.
export const pairs:Record<string,string[]> = {neuro:["primary","icu2"],heart:["cardio","karo"]};
export const departments = [
  {id:"neuro",label:"ПСО + ОРИТ-2"},
  {id:"heart",label:"КО-2 + КАРО"},
  {id:"icu2_other",label:"ОРИТ-2 · Другие"},
  {id:"septic",label:"ОРИТ-1 · Гнойная"},
  {id:"clean",label:"ОРИТ-1 · Чистая"},
  {id:"trauma",label:"Травма"},
];
export const summary = [
  {id:"total",label:"Всего охвачено",members:[...departments.map(d=>d.id),unitMetric]},
];
export const fields = [
  ...departments.map(({id,label})=>{
    const [group,kind]=label.split(" · ");
    return {id,group,label:kind??"Первичные МДРК"};
  }),
  {id:"consult",group:"Консультации",label:"Первичные"},
  {id:"consult_dynamics",group:"Консультации",label:"В динамике"},
];
export function isStoredMetric(id:unknown){
  return typeof id==="string" && (fields.some(f=>f.id===id)||Object.values(pairs).flat().includes(id)||id==="discharge"||id===unitMetric);
}
type Read=(id:string)=>number|null;
export function combined(id:string,read:Read,exists=(key:string)=>read(key)!==null){
  return pairs[id]&&!exists(id)?weekSum(pairs[id].map(read)):read(id);
}
export function dailyReport(read:Read,exists?:(key:string)=>boolean){
  const values:Record<string,number|null>={};
  for(const field of fields)values[field.id]=combined(field.id,read,exists);
  values[unitMetric]=read(unitMetric)??null;
  for(const row of summary)values[row.id]=weekSum(row.members.map(id=>values[id]));
  return {
    values,
    entered:values[unitMetric]!==null||fields.some(field=>values[field.id]!==null),
    missing:departments.filter(({id})=>values[id]===null),
  };
}
