import {unitMetric} from "./units";
import {fields} from "./daily-total";
import {editableMetrics} from "./google-intake";
import type {State} from "./device";

const utf8=new TextEncoder();
async function aes(domain:string,secret:string){
 const raw=await crypto.subtle.digest("SHA-256",utf8.encode(domain+"/"+secret));
 return crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt","decrypt"]);
}
export async function contact(card:string,secret:string){
 const bytes=Uint8Array.from(atob(card.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
 const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12)},await aes("ormr-contact-v1",secret),bytes.slice(12));
 return JSON.parse(new TextDecoder().decode(clear)) as [string,string];
}
export type Item=[number,number|null,string,(string|null)?];
export function changesForDay(state:State,day:string){
 const items:Item[]=[];
 function add(metric:string,value:number|null,token:string,units?:string|null){
  if(metric===unitMetric){items.push([fields.length,value,token,units??null]);return;}
  const pos=fields.findIndex(field=>field.id===metric);
  if(pos>=0)items.push([pos,value,token]);
 }
 for(const item of Object.values(state.pending))if(item.day===day)add(item.metric,item.value,item.token,item.units);
 for(const [pos,item] of Object.entries(state.googlePending?.[day]??{}))add(editableMetrics[Number(pos)],item.value,item.token);
 return items.sort(([a],[b])=>a-b);
}
export async function seal(member:number,secret:string,day:string,items:Item[]){
 const iv=crypto.getRandomValues(new Uint8Array(12)),prefix="ORMR1."+member+".";
 const clear=utf8.encode(JSON.stringify([day,Date.now(),items]));
 const body=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf8.encode(prefix)},await aes("ormr-report-v1",secret),clear);
 return prefix+btoa(String.fromCharCode(...iv,...new Uint8Array(body))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
