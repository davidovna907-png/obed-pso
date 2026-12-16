// Each day's optional list and its numeric total share one journal revision.
export const unitMetric="other_units";
export type Unit=[string,number];
export type Entry={name:string;amount:string};
export const maxUnits=5;
export const nameLength=26;
export const normalizeName=(name:string)=>name.trim().replace(/\s+/g," ").replace(/[‐‑–—]/g,"-");
export const unitKey=(name:string)=>normalizeName(name).toLowerCase().replace(/\s*([-№])\s*/g,"$1");
export const blank=():Entry=>({name:"",amount:""});
export function validateEntries(entries:Entry[]){
 const units:Unit[]=[],seen=new Set<string>();
 let error="",total=0;
 for(const {name:raw,amount} of entries){
  const name=normalizeName(raw),key=unitKey(name);
  if(!name&&!amount)continue;
  if(!name||!amount){error="Укажите и название отделения, и число первичных приёмов.";break;}
  if(name.length>nameLength||!/[а-яёa-z]/i.test(name)||!/^[а-яёa-z0-9 №.,()\/+\-]+$/i.test(name)){
   error="Укажите короткое название отделения, например «Урология».";break;
  }
  if(seen.has(key)){error="Отделение повторяется. Объедините его приёмы в одной строке.";break;}
  if(!/^\d{1,7}$/.test(amount)||total+Number(amount)>9999999){error="Проверьте количество первичных приёмов.";break;}
  seen.add(key);
  total+=Number(amount);
  units.push([name,Number(amount)]);
 }
 if(entries.length>maxUnits)error="Слишком много строк.";
 return {units,error,value:units.length?total:null,packed:units.length?JSON.stringify(units):null};
}
export function unpack(text?:string|null):Unit[]{
 if(!text)return [];
 try{
  const rows=JSON.parse(text);
  if(!Array.isArray(rows)||rows.length>maxUnits||!rows.every(r=>Array.isArray(r)&&r.length===2&&typeof r[0]==="string"&&Number.isSafeInteger(r[1])))return [];
  return rows;
 }catch{return [];}
}
export const entriesOf=(packed?:string|null)=>unpack(packed).map(([name,n])=>({name,amount:String(n)}));
export const describe=(packed?:string|null)=>unpack(packed).map(([name,n])=>name+" · "+n).join(", ")||"пусто";
export function validUnits(packed:unknown,value:unknown){
 if(packed===null)return value===null;
 if(typeof packed!=="string"||packed.length>640)return false;
 const result=validateEntries(entriesOf(packed));
 return !result.error&&result.packed===packed&&result.value===value;
}
